#!/usr/bin/env node
'use strict';
/**
 * Local CLI for Usage Quota (PrySky Labs)
 * Usage:
 *   ai-quota [status] [--json]
 *   ai-quota best
 *   ai-quota projects [days]
 *   ai-quota hit <claude|gemini|codex|cursor|copilot>
 *   ai-quota sync <agent> <remainingPct>
 */

const core = require('../lib/quota-core');

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--mcp') || (argv[0] && argv[0].toLowerCase() === 'mcp')) {
    require('../mcp/server');
    return;
  }
  const asJson = argv.includes('--json');
  const args = argv.filter((a) => a !== '--json');
  const cmd = (args[0] || 'status').toLowerCase();

  const snap = await core.getFullSnapshotAsync();

  if (cmd === 'projects') {
    const days = Math.max(1, Number(args[1]) || 30);
    const rows = core.computeProjectBreakdown(snap.rawByAgent, days, snap.nowMs);
    if (asJson) {
      console.log(JSON.stringify({ days, projects: rows }, null, 2));
      return;
    }
    console.log(`\nUsage Quota — Per-Project Breakdown (Last ${days}d)\n` + '-'.repeat(68));
    if (rows.length === 0) {
      console.log('No local AI sessions found in the selected period.');
      return;
    }
    rows.slice(0, 20).forEach((r, idx) => {
      console.log(
        `${String(idx + 1).padStart(2, ' ')}. ${r.project.padEnd(28, ' ')} | API Val ${core.formatUsd(r.apiValueUsd).padStart(8, ' ')} | Tokens ${core.formatTokens(r.tokens).padStart(7, ' ')} | [${r.agents.join(', ')}]`
      );
    });
    return;
  }

  if (cmd === 'best') {
    if (asJson) {
      console.log(JSON.stringify({ bestAgent: snap.bestAgent || null }, null, 2));
      return;
    }
    if (!snap.bestAgent) {
      console.log('No local AI session logs detected yet.');
      return;
    }
    console.log(`Best Available Now: ${snap.bestAgent.name}`);
    return;
  }

  if (cmd === 'hit' && args[1]) {
    const agentId = args[1].toLowerCase();
    const s = snap.summaries.find((x) => x.id === agentId);
    if (!s) {
      console.error(`Unknown agent '${agentId}'. Valid: claude, gemini, codex, cursor, copilot`);
      process.exit(1);
    }
    const nowMs = Date.now();
    const expiresAtTs = s.resetAt && s.resetAt > nowMs ? s.resetAt : nowMs + core.FIVE_HOURS_MS;
    const st = snap.state;
    st.calibrations = st.calibrations || {};
    const ceiling = s.statsWindow.usd > 0.05 ? Number(s.statsWindow.usd.toFixed(4)) : null;
    st.calibrations[agentId] = { learnedCeilingUsd: ceiling, blockedUntilTs: expiresAtTs, updatedAt: nowMs };
    core.saveLocalState(st);
    console.log(`Recorded rate-limit for ${s.name}. Resets in ${core.formatDuration(expiresAtTs - nowMs)}.`);
    return;
  }

  if (cmd === 'sync' && args[1]) {
    const agentId = args[1].toLowerCase();
    const numPct = Number(args[2]);
    if (args[2] === undefined || args[2] === '' || !Number.isFinite(numPct) || numPct < 0 || numPct > 100) {
      console.error('Invalid percentage. Usage: ai-quota sync <agent> <0..100>');
      process.exit(1);
    }
    const pct = Math.round(numPct);
    const s = snap.summaries.find((x) => x.id === agentId);
    if (!s) {
      console.error(`Unknown agent '${agentId}'.`);
      process.exit(1);
    }
    const nowMs = Date.now();
    const expiresAtTs = s.resetAt && s.resetAt > nowMs ? s.resetAt : nowMs + core.FIVE_HOURS_MS;
    const st = snap.state;
    st.calibrations = st.calibrations || {};
    const usedFrac = (100 - pct) / 100;
    const ceiling = s.statsWindow.usd > 0.05 && usedFrac >= 0.1
      ? Number((s.statsWindow.usd / usedFrac).toFixed(4))
      : (st.calibrations[agentId] && st.calibrations[agentId].learnedCeilingUsd) || null;
    st.calibrations[agentId] = {
      learnedCeilingUsd: ceiling,
      blockedUntilTs: pct === 0 ? expiresAtTs : null,
      manualSync: { atTs: nowMs, expiresAtTs, remainingPct: pct }
    };
    core.saveLocalState(st);
    console.log(`Synced ${s.name} at ${pct}% remaining.`);
    return;
  }

  if (asJson) {
    console.log(JSON.stringify({ bestAgent: snap.bestAgent, agents: snap.summaries }, null, 2));
    return;
  }

  console.log('\nUsage Quota (PrySky Labs · 100% Local Telemetry)\n' + '='.repeat(68));
  if (snap.bestAgent) {
    console.log(`Best Available Now: ${snap.bestAgent.name}\n`);
  }
  for (const s of snap.summaries) {
    const win = s.isCoolingDown
      ? `Cooling (${core.formatDuration(s.resetsInMs)})`
      : s.remainingPct !== null
      ? `${s.remainingPct}% left`
      : s.quotaType === 'monthly'
      ? `Monthly (${core.formatDuration(s.resetsInMs)})`
      : s.windowActive
      ? `Resets in ${core.formatDuration(s.resetsInMs)}`
      : 'Fresh 5h';
    const money = s.billingMode === 'api'
      ? `Spent Today ${core.formatUsd(s.statsToday.meteredUsd)}`
      : `Plan $${s.monthlyPrice}/mo · 30d Val ${core.formatUsd(s.stats30d.usd)}${s.roiMultiple ? ` (${s.roiMultiple.toFixed(1)}x ROI)` : ''}`;
    console.log(`- ${s.name.padEnd(21, ' ')} | ${win.padEnd(20, ' ')} | ${money}`);
  }
  console.log('');
}

main().catch((err) => {
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
});
