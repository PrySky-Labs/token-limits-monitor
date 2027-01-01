#!/usr/bin/env node
'use strict';
/**
 * Zero-dependency MCP Server (`stdio`) for Usage Quota (PrySky Labs)
 *
 * Compatible with both newline-delimited JSON-RPC 2.0 (MCP 2024-11-05 / 2025-06-18 stdio spec)
 * and Content-Length framed JSON-RPC. Never writes non-JSON output to stdout.
 */

const core = require('../lib/quota-core');

const SERVER_INFO = {
  name: 'token-limits-monitor',
  version: '1.1.29'
};

const TOOLS = [
  {
    name: 'ai_quota_status',
    description: 'Check live 5-hour session reset countdowns, monthly quota pools, calibrated % remaining, Best Available Agent for the next prompt, Subscription ROI, and real dollar spend across Claude Code, Gemini / Antigravity, OpenAI Codex, Cursor & GitHub Copilot (100% local, zero ban risk).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'ai_quota_best_agent',
    description: 'Recommend the freshest installed AI coding agent right now based on 5-hour window state, cooldown timers, and calibrated remaining quota.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'ai_quota_project_costs',
    description: 'Break down local AI token usage, equivalent API value, and metered dollar spend per project folder over the requested number of days.',
    inputSchema: {
      type: 'object',
      properties: {
        days: {
          type: 'number',
          description: 'Lookback window in days (e.g. 1 for today, 7 for weekly, 30 for monthly; default: 30).'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of top projects to return (default: 15).'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'ai_quota_calibrate',
    description: 'Calibrate an AI agent\'s real quota ceiling ("hit_limit" when rate-limited right now, "sync_pct" to match settings %, "set_plan" to configure flat subscription vs Paid API, or "clear").',
    inputSchema: {
      type: 'object',
      properties: {
        agent: {
          type: 'string',
          enum: ['claude', 'gemini', 'codex', 'cursor', 'copilot'],
          description: 'Target AI agent ID.'
        },
        action: {
          type: 'string',
          enum: ['hit_limit', 'sync_pct', 'set_plan', 'clear'],
          description: 'Calibration or plan action to apply.'
        },
        remainingPct: {
          type: 'number',
          description: 'Current % remaining (0-100) when action is "sync_pct".'
        },
        billingMode: {
          type: 'string',
          enum: ['subscription', 'api'],
          description: 'Billing mode when action is "set_plan".'
        },
        monthlyPrice: {
          type: 'number',
          description: 'Monthly subscription price in USD (e.g. 0, 10, 20, 100, 200) when action is "set_plan".'
        }
      },
      required: ['agent', 'action'],
      additionalProperties: false
    }
  }
];

function describeAgentWindow(s) {
  if (!s) return 'Resting';
  if (s.isCoolingDown) {
    return `LIMIT HIT (resets in ${core.formatDuration(s.resetsInMs)})`;
  }
  if (s.remainingPct !== null) {
    const winTag = s.hasOfficialAgyQuota && s.agyActiveWindowKind === 'weekly' ? 'weekly ' : '';
    const basePct = (s.quotaType === '5h' || s.hasOfficialAgyQuota) && s.windowActive && s.resetsInMs > 0
      ? `${s.remainingPct}% ${winTag}left (resets in ${core.formatDuration(s.resetsInMs)})`
      : `${s.remainingPct}% ${winTag}left`;
    const burnSuffix = s.burnRate && s.burnRate.willExhaustBeforeReset
      ? ` [Pace -${s.burnRate.burnPctPerHour}%/h (~${core.formatDuration(s.burnRate.etaZeroMs)} left)]`
      : '';
    return `${basePct}${burnSuffix}`;
  }
  if (s.quotaType === 'monthly') {
    return s.windowActive ? `Monthly Pool (resets in ${core.formatDuration(s.resetsInMs)})` : 'Monthly Pool ready';
  }
  if (s.windowActive) {
    return `Active 5h window (resets in ${core.formatDuration(s.resetsInMs)})`;
  }
  return s.hasLogs ? 'Fresh 5h window ready' : 'No local sessions yet';
}

function formatSummaryLine(s, isActive) {
  const prefix = isActive ? '[ACTIVE] ' : '';
  const winStr = describeAgentWindow(s);

  let moneyStr = '';
  if (s.billingMode === 'api') {
    moneyStr = `Paid API: Spent Today ${core.formatUsd(s.statsToday.meteredUsd)} · 7d ${core.formatUsd(s.stats7d.meteredUsd)} · 30d ${core.formatUsd(s.stats30d.meteredUsd)}`;
  } else {
    const roi = s.roiMultiple !== null && s.stats30d.usd > 0 ? ` (${s.roiMultiple.toFixed(1)}x ROI)` : '';
    moneyStr = `Plan $${s.monthlyPrice}/mo: Today Val ${core.formatUsd(s.statsToday.usd)} · 7d ${core.formatUsd(s.stats7d.usd)} · 30d ${core.formatUsd(s.stats30d.usd)}${roi}`;
  }

  let modelsStr = '';
  if (Array.isArray(s.topModels) && s.topModels.length > 0) {
    modelsStr = ` | Window models: ${s.topModels.map((m) => `${m.name} ${core.formatUsd(m.usd)}`).join(' · ')}`;
  }
  const poolNote = s.sharedPoolNote ? ` | [${s.sharedPoolNote}]` : '';
  let agyNote = '';
  if (s.hasOfficialAgyQuota && s.agyQuotaBuckets) {
    const b = s.agyQuotaBuckets;
    const parts = [];
    if (b.gemini5h || b.geminiWeekly) {
      const gp = [];
      if (b.gemini5h) gp.push(`5h ${b.gemini5h.remainingPct}%`);
      if (b.geminiWeekly) gp.push(`7d ${b.geminiWeekly.remainingPct}%`);
      parts.push(`Gemini ${gp.join(' · ')}`);
    }
    if (b.thirdParty5h || b.thirdPartyWeekly) {
      const tp = [];
      if (b.thirdParty5h) tp.push(`5h ${b.thirdParty5h.remainingPct}%`);
      if (b.thirdPartyWeekly) tp.push(`7d ${b.thirdPartyWeekly.remainingPct}%`);
      parts.push(`Claude/GPT ${tp.join(' · ')}`);
    }
    if (parts.length > 0) agyNote = ` | [Official agy CLI: ${parts.join(' | ')}]`;
  }

  return `- ${prefix}${s.name}: ${winStr} | ${moneyStr} | Today turns: ${s.statsToday.turns} (${core.formatTokens(s.statsWindow.tokens)} win tokens)${modelsStr}${poolNote}${agyNote}`;
}

function formatSummary30dLine(s30) {
  if (!s30) return '$0.00';
  if (s30.activeSubPriceUsd > 0 && s30.meteredApiUsd > 0) {
    return `${core.formatUsd(s30.apiValueUsd)} API value on $${s30.activeSubPriceUsd}/mo active plans (${s30.roiMultiple.toFixed(1)}x ROI) + ${core.formatUsd(s30.meteredApiUsd)} Paid API`;
  }
  if (s30.activeSubPriceUsd > 0) {
    return `${core.formatUsd(s30.apiValueUsd)} API value on $${s30.activeSubPriceUsd}/mo active plans (${s30.roiMultiple.toFixed(1)}x ROI)`;
  }
  if (s30.meteredApiUsd > 0) {
    return `Paid API spent: ${core.formatUsd(s30.meteredApiUsd)}`;
  }
  return `${core.formatUsd(s30.apiValueUsd)} API value`;
}

async function callTool(name, args = {}) {
  if (name === 'ai_quota_status') {
    const snap = await core.getFullSnapshotAsync();
    const lines = ['=== Usage Quota (100% Local Telemetry · PrySky Labs) ==='];
    if (snap.activeAgent) {
      lines.push(`Working Now: ${snap.activeAgent.name} — ${describeAgentWindow(snap.activeAgent)}`);
    } else {
      lines.push('Working Now: Resting (all 5h windows fresh)');
    }
    if (snap.backupAgent) {
      lines.push(`Backup Ready: ${snap.backupAgent.name} — ${describeAgentWindow(snap.backupAgent)}`);
    } else if (snap.activeAgent) {
      lines.push('Backup Ready: No other agents detected on this PC');
    } else {
      lines.push('Backup Ready: Waiting for first session');
    }
    lines.push(`Last 30 Days: ${formatSummary30dLine(snap.summary30d)}`);
    lines.push('');

    const ordered = snap.orderedSummaries || snap.summaries;
    const detected = ordered.filter((s) => s.isDetected);
    const undetected = ordered.filter((s) => !s.isDetected);

    for (const s of detected) {
      lines.push(formatSummaryLine(s, Boolean(snap.activeAgent && snap.activeAgent.id === s.id)));
    }
    if (undetected.length > 0) {
      lines.push(`- Not found on this PC: ${undetected.map((u) => u.name).join(', ')}`);
    }
    return lines.join('\n');
  }

  if (name === 'ai_quota_best_agent') {
    const snap = await core.getFullSnapshotAsync();
    if (!snap.bestAgent && !snap.activeAgent) {
      return 'No local AI session logs or calibrated limits detected yet on this workstation.';
    }
    const out = [];
    if (snap.activeAgent) {
      out.push(`Working Now: ${snap.activeAgent.name} (${describeAgentWindow(snap.activeAgent)})`);
    }
    if (snap.bestAgent) {
      out.push(`Recommended Agent Right Now: ${snap.bestAgent.name} (${describeAgentWindow(snap.bestAgent)})`);
    }
    if (snap.backupAgent && (!snap.bestAgent || snap.backupAgent.id !== snap.bestAgent.id)) {
      out.push(`Backup Ready: ${snap.backupAgent.name} (${describeAgentWindow(snap.backupAgent)})`);
    }
    const cooling = snap.summaries.filter((s) => s.isCoolingDown);
    if (cooling.length > 0) {
      out.push(`Currently Cooling Down: ${cooling.map((c) => `${c.name} (${core.formatDuration(c.resetsInMs)})`).join(', ')}`);
    }
    return out.join('\n');
  }

  if (name === 'ai_quota_project_costs') {
    const days = Math.max(1, Number(args.days) || 30);
    const limit = Math.max(1, Math.min(50, Number(args.limit) || 15));
    const snap = await core.getFullSnapshotAsync();
    const rows = core.computeProjectBreakdown(snap.rawByAgent, days, snap.nowMs).slice(0, limit);
    if (rows.length === 0) {
      return `No local AI activity found across projects in the last ${days} day(s).`;
    }
    const lines = [`=== Per-Project AI Usage & Value (Last ${days}d) ===`];
    rows.forEach((r, idx) => {
      lines.push(
        `${idx + 1}. ${r.project} — API Value: ${core.formatUsd(r.apiValueUsd)} | Metered: ${core.formatUsd(r.meteredUsd)} | Tokens: ${core.formatTokens(r.tokens)} | Turns: ${r.turns} [${r.agents.join(', ')}]`
      );
    });
    return lines.join('\n');
  }

  if (name === 'ai_quota_calibrate') {
    const agentId = String(args.agent || '').toLowerCase();
    const def = core.AGENT_DEFS.find((d) => d.id === agentId);
    if (!def) throw new Error(`Unknown agent: ${agentId}`);

    const snap = await core.getFullSnapshotAsync();
    const summary = snap.summaries.find((s) => s.id === agentId);
    const st = snap.state;
    st.plans = st.plans || {};
    st.calibrations = st.calibrations || {};

    if (args.action === 'clear') {
      delete st.calibrations[agentId];
      core.saveLocalState(st);
      return `Cleared learned quota ceiling for ${def.name}.`;
    }

    if (args.action === 'set_plan') {
      const mode = args.billingMode === 'api' ? 'api' : 'subscription';
      const price = Number.isFinite(Number(args.monthlyPrice)) ? Number(args.monthlyPrice) : def.defaultPrice;
      st.plans[agentId] = { billingMode: mode, monthlyPrice: price };
      core.saveLocalState(st);
      return mode === 'api'
        ? `Updated ${def.name} to Paid API / Overages mode.`
        : `Updated ${def.name} to Subscription Plan ($${price}/mo).`;
    }

    const nowMs = Date.now();
    const expiresAtTs = summary && summary.resetAt && summary.resetAt > nowMs
      ? summary.resetAt
      : nowMs + core.FIVE_HOURS_MS;
    const prevCal = st.calibrations[agentId] || {};

    if (args.action === 'hit_limit') {
      let nextCeiling = prevCal.learnedCeilingUsd || null;
      let nextBurnCeiling = prevCal.learnedCeilingBurnUsd || null;
      if (summary && summary.statsWindow.usd > 0.05) {
        nextCeiling = nextCeiling
          ? Number((nextCeiling * 0.3 + summary.statsWindow.usd * 0.7).toFixed(4))
          : Number(summary.statsWindow.usd.toFixed(4));
        const winBurn = summary.statsWindow.burnUsd || summary.statsWindow.usd;
        nextBurnCeiling = nextBurnCeiling
          ? Number((nextBurnCeiling * 0.3 + winBurn * 0.7).toFixed(4))
          : Number(winBurn.toFixed(4));
      }
      st.calibrations[agentId] = {
        learnedCeilingUsd: nextCeiling,
        learnedCeilingBurnUsd: nextBurnCeiling,
        blockedUntilTs: expiresAtTs,
        updatedAt: nowMs
      };
      core.saveLocalState(st);
      return nextCeiling
        ? `Recorded rate-limit for ${def.name} (learned ceiling: $${nextCeiling.toFixed(2)} API value). Resets in ${core.formatDuration(expiresAtTs - nowMs)}.`
        : `Marked ${def.name} as cooling down for ${core.formatDuration(expiresAtTs - nowMs)}.`;
    }

    if (args.action === 'sync_pct') {
      const rawPct = args.remainingPct !== undefined ? args.remainingPct : args.pct;
      const numPct = Number(rawPct);
      if (rawPct === undefined || rawPct === null || rawPct === '' || !Number.isFinite(numPct) || numPct < 0 || numPct > 100) {
        throw new Error('remainingPct is required and must be a number between 0 and 100 (for example: {"action":"sync_pct","agent":"claude","remainingPct":45}).');
      }
      const pct = Math.round(numPct);
      let nextCeiling = prevCal.learnedCeilingUsd || null;
      let nextBurnCeiling = prevCal.learnedCeilingBurnUsd || null;
      const usedFrac = (100 - pct) / 100;
      if (summary && summary.statsWindow.usd > 0.05 && usedFrac >= 0.1) {
        nextCeiling = Number((summary.statsWindow.usd / usedFrac).toFixed(4));
        const winBurn = summary.statsWindow.burnUsd || summary.statsWindow.usd;
        nextBurnCeiling = Number((winBurn / usedFrac).toFixed(4));
      }
      st.calibrations[agentId] = {
        learnedCeilingUsd: nextCeiling,
        learnedCeilingBurnUsd: nextBurnCeiling,
        blockedUntilTs: pct === 0 ? expiresAtTs : null,
        manualSync: { atTs: nowMs, expiresAtTs, remainingPct: pct }
      };
      core.saveLocalState(st);
      return `Synced ${def.name} at ${pct}% remaining.`;
    }

    throw new Error(`Unsupported calibration action: ${args.action}`);
  }

  throw new Error(`Unknown tool: ${name}`);
}

let useContentLengthFraming = false;

function sendJsonRpc(msg) {
  const json = JSON.stringify(msg);
  if (useContentLengthFraming) {
    const byteLen = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

async function handleRequest(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;
  if (id === undefined || id === null) return;

  try {
    if (method === 'initialize') {
      const clientProto = (params && params.protocolVersion) || '2024-11-05';
      const supported = ['2025-06-18', '2025-03-26', '2024-11-05'];
      const protocolVersion = supported.includes(clientProto) ? clientProto : '2024-11-05';
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO
        }
      });
      return;
    }

    if (method === 'ping') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params && params.name;
      const toolArgs = (params && params.arguments) || {};
      try {
        const text = await callTool(toolName, toolArgs);
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text }], isError: false }
        });
      } catch (toolErr) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: `Error: ${toolErr.message || String(toolErr)}` }], isError: true }
        });
      }
      return;
    }

    sendJsonRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    });
  } catch (err) {
    sendJsonRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err && err.message ? err.message : 'Internal error' }
    });
  }
}

let rxBuf = Buffer.alloc(0);
let reqQueue = Promise.resolve();

function enqueueRequest(msg) {
  reqQueue = reqQueue.then(() => handleRequest(msg)).catch(() => {});
}

function drainBuffer() {
  while (rxBuf.length > 0) {
    const headAscii = rxBuf.slice(0, Math.min(rxBuf.length, 32)).toString('ascii');
    if (/^Content-Length:/i.test(headAscii)) {
      useContentLengthFraming = true;
      const sepIdx = rxBuf.indexOf('\r\n\r\n');
      if (sepIdx === -1) return;
      const headerStr = rxBuf.slice(0, sepIdx).toString('ascii');
      const m = headerStr.match(/Content-Length:\s*(\d+)/i);
      if (!m) {
        rxBuf = rxBuf.slice(sepIdx + 4);
        continue;
      }
      const len = Number(m[1]);
      const totalNeeded = sepIdx + 4 + len;
      if (rxBuf.length < totalNeeded) return;
      const bodyStr = rxBuf.slice(sepIdx + 4, totalNeeded).toString('utf8');
      rxBuf = rxBuf.slice(totalNeeded);
      try { enqueueRequest(JSON.parse(bodyStr)); } catch (_) {}
    } else {
      const nlIdx = rxBuf.indexOf(0x0a);
      if (nlIdx === -1) return;
      const lineStr = rxBuf.slice(0, nlIdx).toString('utf8').trim();
      rxBuf = rxBuf.slice(nlIdx + 1);
      if (!lineStr) continue;
      try { enqueueRequest(JSON.parse(lineStr)); } catch (_) {}
    }
  }
}

process.stdin.on('data', (chunk) => {
  rxBuf = Buffer.concat([rxBuf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
  drainBuffer();
});
