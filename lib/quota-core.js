'use strict';
/**
 * Zero-dependency 100% local Usage Quota core (PrySky Labs)
 * Passive Read-Only telemetry across Claude Code, Gemini / Antigravity, OpenAI Codex, Cursor & GitHub Copilot.
 * Zero network requests, zero credential access, zero account ban risk.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const ACTIVE_RECENT_MS = 10 * 60 * 1000;
const LOOKBACK_5H_MS = 48 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SCAN_AGE_MS = 35 * 24 * 60 * 60 * 1000;
const MAX_INITIAL_READ_BYTES = 16 * 1024 * 1024;

const AGENT_DEFS = [
  { id: 'claude', name: 'Claude Code', label: 'Claude', short: 'Cld', defaultPrice: 20, quotaType: '5h' },
  { id: 'gemini', name: 'Gemini / Antigravity', label: 'Gemini', short: 'Gem', defaultPrice: 20, quotaType: '5h' },
  { id: 'codex', name: 'OpenAI Codex', label: 'Codex', short: 'Cdx', defaultPrice: 20, quotaType: '5h' },
  { id: 'cursor', name: 'Cursor', label: 'Cursor', short: 'Cur', defaultPrice: 20, quotaType: 'monthly' },
  { id: 'copilot', name: 'GitHub Copilot', label: 'Copilot', short: 'Cop', defaultPrice: 10, quotaType: 'monthly' }
];

const MODEL_PRICING = [
  { match: /opus-3|claude-3-opus|opus-4-[01]\b|claude-opus-4-202505/i, in: 15.0, out: 75.0, cacheRead: 1.5, cacheWrite: 18.75 },
  { match: /opus[\s.-]*4[.-][2-9]|claude[\s.-]*4[.-][2-9][\s.-]*opus|opus-4\b/i, in: 5.0, out: 25.0, cacheRead: 0.5, cacheWrite: 6.25 },
  { match: /opus-5|claude-opus-5|opus/i, in: 4.0, out: 20.0, cacheRead: 0.4, cacheWrite: 5.0 },
  { match: /haiku/i, in: 0.8, out: 4.0, cacheRead: 0.08, cacheWrite: 1.0 },
  { match: /sonnet[\s.-]*[34]|claude[\s.-]*(?:3(?:[.-][57])?|4(?:[.-]\d)?)[\s.-]*sonnet|claude-sonnet-[34]/i, in: 3.0, out: 15.0, cacheRead: 0.3, cacheWrite: 3.75 },
  { match: /sonnet-5|claude-sonnet-5|claude|sonnet/i, in: 2.0, out: 10.0, cacheRead: 0.2, cacheWrite: 2.5 },
  { match: /flash-lite/i, in: 0.1, out: 0.4, cacheRead: 0.025, cacheWrite: 0.1 },
  { match: /flash/i, in: 0.3, out: 2.5, cacheRead: 0.075, cacheWrite: 0.3 },
  { match: /gemini-4|gemini-3|carbon/i, in: 1.5, out: 10.0, cacheRead: 0.35, cacheWrite: 1.5 },
  { match: /gemini/i, in: 1.25, out: 10.0, cacheRead: 0.31, cacheWrite: 1.25 },
  { match: /mini|nano/i, in: 0.4, out: 1.6, cacheRead: 0.1, cacheWrite: 0.4 },
  { match: /o1-pro|o3-pro|gpt-5(?:\.\d+)?-pro|codex-max/i, in: 15.0, out: 60.0, cacheRead: 3.75, cacheWrite: 15.0 },
  { match: /o3|gpt-4\.1|gpt-4o/i, in: 2.0, out: 8.0, cacheRead: 0.5, cacheWrite: 2.0 },
  { match: /codex|gpt-5|gpt-6/i, in: 1.5, out: 10.0, cacheRead: 0.375, cacheWrite: 1.5 },
  { match: /grok.*mini|grok-3-fast/i, in: 0.3, out: 0.5, cacheRead: 0.075, cacheWrite: 0.3 },
  { match: /grok/i, in: 3.0, out: 15.0, cacheRead: 0.75, cacheWrite: 3.0 },
  { match: /deepseek-reasoner|deepseek-r1/i, in: 0.55, out: 2.19, cacheRead: 0.14, cacheWrite: 0.55 },
  { match: /deepseek/i, in: 0.27, out: 1.1, cacheRead: 0.07, cacheWrite: 0.27 },
  { match: /kimi|moonshot/i, in: 0.6, out: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
  { match: /qwen/i, in: 0.4, out: 1.2, cacheRead: 0.1, cacheWrite: 0.4 },
  { match: /glm/i, in: 0.5, out: 1.5, cacheRead: 0.12, cacheWrite: 0.5 }
];

const DEFAULT_RATE = { in: 2.0, out: 10.0, cacheRead: 0.25, cacheWrite: 2.5 };

function getRateForModel(modelName) {
  const m = String(modelName || '');
  for (let i = 0; i < MODEL_PRICING.length; i++) {
    if (MODEL_PRICING[i].match.test(m)) return MODEL_PRICING[i];
  }
  return DEFAULT_RATE;
}

function computeTokenUsd(modelName, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens) {
  const r = getRateForModel(modelName);
  const inTok = Math.max(0, Number(inputTokens) || 0);
  const outTok = Math.max(0, Number(outputTokens) || 0);
  const crTok = Math.max(0, Number(cacheReadTokens) || 0);
  const cwTok = Math.max(0, Number(cacheWriteTokens) || 0);
  return (inTok * r.in + outTok * r.out + crTok * r.cacheRead + cwTok * r.cacheWrite) / 1000000;
}

function getSubscriptionBurnMultiplier(modelName) {
  const m = String(modelName || '').trim();
  if (!m) return 1.0;
  if (/o1-pro|o3-pro|gpt-5(?:\.\d+)?-pro|codex-max|-(?:tiered-)?xhigh\b/i.test(m)) {
    return 1.5;
  }
  if (/\b(?:codex|gpt-5|gpt-6|o3)\b.*-(?:tiered-)?high\b/i.test(m)) {
    return 1.25;
  }
  return 1.0;
}

function computeSubscriptionBurnUsd(modelName, baseUsd) {
  const cleanUsd = Math.max(0, Number(baseUsd) || 0);
  return cleanUsd * getSubscriptionBurnMultiplier(modelName);
}

function parseTimestamp(raw, fallbackMs) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 1e11 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallbackMs || Date.now();
}

function getAppDataRoot() {
  if (process.platform === 'win32') {
    return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support');
  }
  return process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
}

function getStateFilePath() {
  const base = path.join(os.homedir(), '.config', 'prysky-quota');
  return path.join(base, 'state.json');
}

function loadLocalState() {
  try {
    const p = getStateFilePath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8')) || {};
    }
  } catch (_) {}
  return { plans: {}, calibrations: {} };
}

function saveLocalState(nextState) {
  const p = getStateFilePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(nextState, null, 2) + '\n', 'utf8');
}

async function safeReadDirAsync(dirPath) {
  try {
    if (!dirPath) return [];
    return await fsp.readdir(dirPath, { withFileTypes: true });
  } catch (_) {
    return [];
  }
}

async function statRecentFileAsync(fullPath, nowMs) {
  try {
    const st = await fsp.stat(fullPath);
    if (st.isFile() && st.size > 0 && nowMs - st.mtimeMs <= MAX_SCAN_AGE_MS) {
      return { path: fullPath, mtimeMs: st.mtimeMs, size: st.size };
    }
  } catch (_) {}
  return null;
}

async function collectDirectSubfolderFilesAsync(parentDir, subRelDir, extFilter, nowMs) {
  const results = [];
  const topEntries = await safeReadDirAsync(parentDir);
  for (let i = 0; i < topEntries.length; i++) {
    const top = topEntries[i];
    if (!top.isDirectory()) continue;
    const targetDir = subRelDir
      ? path.join(parentDir, top.name, subRelDir)
      : path.join(parentDir, top.name);
    const files = await safeReadDirAsync(targetDir);
    for (let j = 0; j < files.length; j++) {
      const f = files[j];
      if (!f.isFile() || !extFilter(f.name)) continue;
      const info = await statRecentFileAsync(path.join(targetDir, f.name), nowMs);
      if (info) results.push(info);
    }
  }
  return results;
}

async function collectFlatFilesAsync(dirPath, extFilter, nowMs) {
  const results = [];
  const entries = await safeReadDirAsync(dirPath);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e.isFile() || !extFilter(e.name)) continue;
    const info = await statRecentFileAsync(path.join(dirPath, e.name), nowMs);
    if (info) results.push(info);
  }
  return results;
}

async function collectRecentFilesRecursiveAsync(rootDir, extFilter, maxDepth, nowMs) {
  const results = [];
  async function walk(currentDir, depth) {
    if (depth > maxDepth) return;
    const entries = await safeReadDirAsync(currentDir);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        await walk(fullPath, depth + 1);
      } else if (entry.isFile() && extFilter(entry.name)) {
        const info = await statRecentFileAsync(fullPath, nowMs);
        if (info) results.push(info);
      }
    }
  }
  await walk(rootDir, 0);
  return results;
}

async function readCappedUtf8Async(fileInfo) {
  if (fileInfo.size <= MAX_INITIAL_READ_BYTES) {
    return await fsp.readFile(fileInfo.path, 'utf8');
  }
  let fh = null;
  try {
    fh = await fsp.open(fileInfo.path, 'r');
    const buf = Buffer.allocUnsafe(MAX_INITIAL_READ_BYTES);
    const startOff = fileInfo.size - MAX_INITIAL_READ_BYTES;
    const { bytesRead } = await fh.read(buf, 0, MAX_INITIAL_READ_BYTES, startOff);
    const text = buf.subarray(0, bytesRead).toString('utf8');
    const nl = text.indexOf('\n');
    return nl >= 0 ? text.slice(nl + 1) : text;
  } finally {
    if (fh) {
      try { await fh.close(); } catch (_) {}
    }
  }
}

function normalizeProjectLabel(rawProj) {
  let s = String(rawProj || '').trim();
  if (!s) return 'general';
  try {
    if (s.includes('%')) s = decodeURIComponent(s);
  } catch (_) {}
  const base = path.basename(s.replace(/[\\/]+$/, ''));
  return base || s;
}

function parseClaudeJsonl(content, filePath, fallbackMs, defaultModel = 'claude-sonnet-5-6') {
  const byRequest = new Map();
  const projectKey = path.basename(path.dirname(filePath));
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(line); } catch (_) { continue; }
    const msg = obj.message || obj;
    const usage = (msg && msg.usage) || obj.usage;
    if (!usage || typeof usage !== 'object') continue;

    const inTok = Number(usage.input_tokens) || 0;
    const cwTok = Number(usage.cache_creation_input_tokens) || 0;
    const crTok = Number(usage.cache_read_input_tokens) || 0;
    const outTok = Number(usage.output_tokens) || 0;
    if (inTok + cwTok + crTok + outTok === 0) continue;

    const globalId = msg.id || obj.requestId || obj.uuid || null;
    const dedupKey = globalId ? String(globalId) : `${filePath}:${i}`;
    const ts = parseTimestamp(obj.timestamp || obj.created_at || msg.created_at, fallbackMs);
    const rawModel = msg.model || obj.model || '';
    const model = rawModel || defaultModel;
    const usd = computeTokenUsd(model, inTok, outTok, crTok, cwTok);

    const prev = byRequest.get(dedupKey);
    if (!prev || outTok >= prev.outputTokens) {
      byRequest.set(dedupKey, {
        agent: 'claude',
        dedupId: globalId ? String(globalId) : null,
        ts,
        model,
        modelExplicit: Boolean(rawModel),
        inputTokens: inTok,
        cacheReadTokens: crTok,
        cacheWriteTokens: cwTok,
        outputTokens: outTok,
        usd,
        meteredUsd: usd,
        project: normalizeProjectLabel(obj.cwd || projectKey)
      });
    }
  }
  return Array.from(byRequest.values());
}

function deduplicateClaudeEvents(events) {
  const byGlobalId = new Map();
  const uniqueList = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!ev.dedupId) {
      uniqueList.push(ev);
      continue;
    }
    const prev = byGlobalId.get(ev.dedupId);
    if (!prev || ev.outputTokens >= prev.outputTokens) {
      byGlobalId.set(ev.dedupId, ev);
    }
  }
  return uniqueList.concat(Array.from(byGlobalId.values()));
}

function parseAntigravityTranscript(content, filePath, fallbackMs) {
  const events = [];
  const parts = filePath.split(/[\\/]/);
  const brainIdx = parts.lastIndexOf('brain');
  const convId = brainIdx >= 0 && parts[brainIdx + 1] ? `antigravity:${parts[brainIdx + 1].slice(0, 8)}` : 'antigravity';
  let detectedWorkspace = '';
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(line); } catch (_) { continue; }

    if (!detectedWorkspace && typeof obj.content === 'string') {
      const wsMatch = obj.content.match(/Active Workspaces:\s*\r?\n-\s*([^\r\n]+)/i);
      if (wsMatch && wsMatch[1]) {
        detectedWorkspace = normalizeProjectLabel(wsMatch[1].trim());
      } else {
        const m = obj.content.match(/scratch[\\/]([^\\/\r\n"`<>|#]+)/i);
        if (m && m[1]) detectedWorkspace = normalizeProjectLabel(m[1]);
      }
    }

    if (obj.source !== 'MODEL') continue;
    const inTok = Number(obj.input_tokens) || 0;
    const crTok = Number(obj.cache_read_tokens) || 0;
    const cwTok = Number(obj.cache_creation_tokens) || 0;
    const outTok = (Number(obj.output_tokens) || 0) + (Number(obj.thinking_tokens) || 0);
    if (inTok + crTok + cwTok + outTok === 0) continue;

    const rawModel = obj.model || '';
    const model = rawModel || 'gemini-3-pro';
    const ts = parseTimestamp(obj.created_at || obj.timestamp, fallbackMs);
    const usd = computeTokenUsd(model, inTok, outTok, crTok, cwTok);
    events.push({
      agent: 'gemini',
      ts,
      model,
      modelExplicit: Boolean(rawModel),
      inputTokens: inTok,
      cacheReadTokens: crTok,
      cacheWriteTokens: cwTok,
      outputTokens: outTok,
      usd,
      meteredUsd: usd,
      project: detectedWorkspace || convId
    });
  }
  return events;
}

function parseGeminiCliJsonl(content, filePath, fallbackMs) {
  const byMsgId = new Map();
  const chatDir = path.dirname(filePath);
  const projDir = path.dirname(chatDir);
  let projectKey = path.basename(projDir);
  try {
    const rootMarker = path.join(projDir, '.project_root');
    if (fs.existsSync(rootMarker)) {
      projectKey = normalizeProjectLabel(fs.readFileSync(rootMarker, 'utf8').trim() || projectKey);
    }
  } catch (_) {}

  function recordMsg(m, idxKey) {
    if (!m || typeof m !== 'object') return;
    if (m.type && m.type !== 'gemini' && m.type !== 'model') return;
    const tok = m.tokens || m.usageMetadata;
    if (!tok || typeof tok !== 'object') return;

    const rawInput = Number(tok.input || tok.promptTokenCount) || 0;
    const crTok = Number(tok.cached || tok.cachedContentTokenCount) || 0;
    const inTok = Math.max(0, rawInput - crTok);
    const outTok =
      (Number(tok.output || tok.candidatesTokenCount) || 0) +
      (Number(tok.thoughts || tok.thoughtsTokenCount) || 0);
    if (inTok + crTok + outTok === 0) return;

    const rawModel = m.model || '';
    const model = rawModel || 'gemini-2.5-pro';
    const ts = parseTimestamp(m.timestamp, fallbackMs);
    const usd = computeTokenUsd(model, inTok, outTok, crTok, 0);
    byMsgId.set(String(m.id || idxKey), {
      agent: 'gemini',
      ts,
      model,
      modelExplicit: Boolean(rawModel),
      inputTokens: inTok,
      cacheReadTokens: crTok,
      cacheWriteTokens: 0,
      outputTokens: outTok,
      usd,
      meteredUsd: usd,
      project: projectKey
    });
  }

  const lines = content.trim().split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(line); } catch (_) { continue; }
    if (Array.isArray(obj.messages)) {
      obj.messages.forEach((m, idx) => recordMsg(m, `${filePath}:${idx}`));
    }
    if (obj.tokens || obj.type === 'gemini') recordMsg(obj, `${filePath}:L${i}`);
    if (obj.$set && typeof obj.$set === 'object') {
      if (obj.$set.messages && typeof obj.$set.messages === 'object') {
        for (const [k, v] of Object.entries(obj.$set.messages)) recordMsg(v, `${filePath}:M${k}`);
      }
      for (const [k, v] of Object.entries(obj.$set)) {
        if (k.startsWith('messages.') && v && typeof v === 'object') recordMsg(v, `${filePath}:${k}`);
      }
    }
  }
  return Array.from(byMsgId.values());
}

function extractCodexOutTokens(u) {
  const rawIn = Number(u.input_tokens) || 0;
  const rawOut = Number(u.output_tokens) || 0;
  const reasoning = Number(u.reasoning_output_tokens) || 0;
  const total = Number(u.total_tokens) || 0;
  if (total > 0 && rawIn + rawOut >= total) return rawOut;
  if (reasoning > 0 && rawOut >= reasoning && total === 0) return rawOut;
  return rawOut + reasoning;
}

function parseCodexJsonl(content, filePath, fallbackMs) {
  const events = [];
  let currentModel = 'gpt-5-codex';
  let sawExplicitModel = false;
  let currentProject = normalizeProjectLabel(path.dirname(filePath));
  let prevTotals = { in: 0, cr: 0, cw: 0, out: 0 };
  let lastSnapshotSig = '';
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(line); } catch (_) { continue; }
    const payload = obj.payload || obj;
    const evType = payload.type || obj.type;

    if (evType === 'turn_context' || evType === 'session_meta') {
      if (payload.model || obj.model) {
        currentModel = payload.model || obj.model;
        sawExplicitModel = true;
      }
      if (payload.cwd || obj.cwd) currentProject = normalizeProjectLabel(payload.cwd || obj.cwd);
      lastSnapshotSig = '';
      continue;
    }

    const info = payload.info || obj.info || payload;
    if (evType !== 'token_count' && !info.last_token_usage && !info.total_token_usage) continue;

    let inTok = 0, crTok = 0, cwTok = 0, outTok = 0;
    if (info.total_token_usage && typeof info.total_token_usage === 'object') {
      const t = info.total_token_usage;
      const totCr = Number(t.cached_input_tokens || t.cache_read_input_tokens) || 0;
      const totIn = Math.max(0, (Number(t.input_tokens) || 0) - totCr);
      const totCw = Number(t.cache_write_input_tokens) || 0;
      const totOut = extractCodexOutTokens(t);

      inTok = Math.max(0, totIn - prevTotals.in);
      crTok = Math.max(0, totCr - prevTotals.cr);
      cwTok = Math.max(0, totCw - prevTotals.cw);
      outTok = Math.max(0, totOut - prevTotals.out);
      prevTotals = { in: totIn, cr: totCr, cw: totCw, out: totOut };
    } else if (info.last_token_usage && typeof info.last_token_usage === 'object') {
      const u = info.last_token_usage;
      const sig = `${u.input_tokens || 0}:${u.cached_input_tokens || 0}:${u.output_tokens || 0}:${u.reasoning_output_tokens || 0}`;
      if (sig === lastSnapshotSig) continue;
      lastSnapshotSig = sig;
      crTok = Number(u.cached_input_tokens || u.cache_read_input_tokens) || 0;
      inTok = Math.max(0, (Number(u.input_tokens) || 0) - crTok);
      cwTok = Number(u.cache_write_input_tokens) || 0;
      outTok = extractCodexOutTokens(u);
    }

    if (inTok + crTok + cwTok + outTok === 0) continue;
    const inlineModel = info.model || payload.model || obj.model || '';
    const effectiveModel = inlineModel || currentModel;
    const ts = parseTimestamp(obj.timestamp || payload.timestamp, fallbackMs);
    const usd = computeTokenUsd(effectiveModel, inTok, outTok, crTok, cwTok);
    const burnUsd = computeSubscriptionBurnUsd(effectiveModel, usd);
    events.push({
      agent: 'codex',
      ts,
      model: effectiveModel,
      modelExplicit: Boolean(inlineModel || sawExplicitModel),
      inputTokens: inTok,
      cacheReadTokens: crTok,
      cacheWriteTokens: cwTok,
      outputTokens: outTok,
      usd,
      burnUsd,
      meteredUsd: usd,
      project: currentProject
    });
  }
  return events;
}

function parseCursorTranscript(content, filePath, fallbackMs) {
  const events = [];
  const parts = filePath.split(/[\\/]/);
  const projIdx = parts.lastIndexOf('projects');
  const sessIdx = parts.lastIndexOf('sessions');
  let projectKey = 'cursor-project';
  if (projIdx >= 0 && parts[projIdx + 1]) {
    projectKey = parts[projIdx + 1];
  } else if (sessIdx >= 0 && parts[sessIdx + 1]) {
    projectKey = normalizeProjectLabel(parts[sessIdx + 1]);
  }
  const lines = content.split('\n');

  let rollingContextChars = 2000;
  let pendingUserChars = 0;
  let awaitingTurnContextCharge = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line[0] !== '{') continue;
    let obj;
    try { obj = JSON.parse(line); } catch (_) { continue; }

    const usage = obj.usage || (obj.message && obj.message.usage);
    const rawModel = obj.model || (obj.message && obj.message.model) || '';
    const model = rawModel || 'claude-sonnet-4-5';
    const ts = parseTimestamp(obj.timestamp || obj.createdAt || obj.created_at, fallbackMs);

    if (usage && (usage.input_tokens || usage.promptTokens || usage.output_tokens || usage.completionTokens)) {
      const inTok = Number(usage.input_tokens || usage.promptTokens) || 0;
      const crTok = Number(usage.cache_read_input_tokens || usage.cachedTokens) || 0;
      const cwTok = Number(usage.cache_creation_input_tokens) || 0;
      const outTok = Number(usage.output_tokens || usage.completionTokens) || 0;
      const usd = computeTokenUsd(model, inTok, outTok, crTok, cwTok);
      events.push({
        agent: 'cursor', ts, model, modelExplicit: Boolean(rawModel), inputTokens: inTok, cacheReadTokens: crTok,
        cacheWriteTokens: cwTok, outputTokens: outTok, usd, meteredUsd: usd, project: projectKey
      });
      continue;
    }

    const role = String(
      obj.role || obj.type || obj.sessionUpdate || (obj.message && obj.message.role) || ''
    ).toLowerCase();
    const charLen = JSON.stringify(obj.content || obj.text || obj.message || obj).length;

    if (role.includes('user') || role.includes('human')) {
      pendingUserChars += charLen;
      rollingContextChars = Math.min(160000, rollingContextChars + charLen);
      awaitingTurnContextCharge = true;
    } else if (role.includes('tool_result')) {
      pendingUserChars += Math.min(16000, charLen);
    } else if (role.includes('assistant') || role.includes('model') || role.includes('agent') || obj.toolCalls || obj.tool_calls) {
      const outTok = Math.max(25, Math.ceil(charLen / 4));
      const freshInTok = Math.max(40, Math.ceil(pendingUserChars / 4));
      const cachedInTok = awaitingTurnContextCharge ? Math.ceil(rollingContextChars / 4) : 0;
      const usd = computeTokenUsd(model, freshInTok, outTok, cachedInTok, 0);
      events.push({
        agent: 'cursor', ts, model, modelExplicit: Boolean(rawModel), inputTokens: freshInTok, cacheReadTokens: cachedInTok,
        cacheWriteTokens: 0, outputTokens: outTok, usd, meteredUsd: usd, project: projectKey
      });
      awaitingTurnContextCharge = false;
      rollingContextChars = Math.min(160000, rollingContextChars + Math.min(12000, charLen));
      pendingUserChars = 0;
    }
  }
  return events;
}

function parseCopilotChatJsonl(content, filePath, fallbackMs) {
  const requestsByIdx = new Map();
  const wsDir = path.dirname(path.dirname(filePath));
  let projectKey = path.basename(wsDir) || 'vscode-chat';
  try {
    const wsJson = path.join(wsDir, 'workspace.json');
    if (fs.existsSync(wsJson)) {
      const w = JSON.parse(fs.readFileSync(wsJson, 'utf8'));
      const uri = w.folder || w.workspace || '';
      if (uri) projectKey = normalizeProjectLabel(decodeURIComponent(uri.replace(/^file:\/\/\/?/, '')));
    }
  } catch (_) {}

  function mergeReq(idx, reqObj) {
    if (!reqObj || typeof reqObj !== 'object') return;
    requestsByIdx.set(idx, Object.assign({}, requestsByIdx.get(idx) || {}, reqObj));
  }

  const trimmed = content.trim();
  if (!trimmed) return [];
  if (trimmed[0] === '{' && !trimmed.includes('\n{"kind":')) {
    try {
      const full = JSON.parse(trimmed);
      if (Array.isArray(full.requests)) full.requests.forEach((r, idx) => mergeReq(idx, r));
    } catch (_) {}
  }

  if (requestsByIdx.size === 0) {
    let nextPushIdx = 0;
    const lines = trimmed.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line[0] !== '{') continue;
      let op;
      try { op = JSON.parse(line); } catch (_) { continue; }
      if (op.kind === 0 && op.v && Array.isArray(op.v.requests)) {
        op.v.requests.forEach((r, idx) => {
          mergeReq(idx, r);
          nextPushIdx = Math.max(nextPushIdx, idx + 1);
        });
      } else if (op.kind === 2 && Array.isArray(op.k) && op.k[0] === 'requests') {
        const items = Array.isArray(op.v) ? op.v : [op.v];
        for (const item of items) mergeReq(nextPushIdx++, item);
      } else if (op.kind === 1 && Array.isArray(op.k) && op.k[0] === 'requests' && typeof op.k[1] === 'number') {
        const prev = requestsByIdx.get(op.k[1]) || {};
        if (op.k[2]) {
          prev[op.k[2]] = op.v;
          requestsByIdx.set(op.k[1], prev);
        }
      }
    }
  }

  const events = [];
  const nowLimit = Date.now() + 24 * 60 * 60 * 1000;
  for (const [, req] of requestsByIdx.entries()) {
    let rawModel = req.modelId || (req.result && req.result.metadata && req.result.metadata.model) || '';
    if (req.result && typeof req.result.details === 'string' && req.result.details.includes('•')) {
      rawModel = req.result.details.split('•')[0].trim() || rawModel;
    }
    const model = rawModel || 'gpt-4.1';
    const metaUsage = (req.result && req.result.metadata && req.result.metadata.usage) || {};
    let promptTok = Number(req.promptTokens || metaUsage.promptTokens || metaUsage.input_tokens) || 0;
    let compTok = Number(req.completionTokens || metaUsage.completionTokens || metaUsage.output_tokens) || 0;

    if (promptTok === 0 && compTok === 0) {
      const msgText = JSON.stringify(req.message || '');
      const respText = JSON.stringify(req.response || '');
      if (msgText.length > 10 || respText.length > 10) {
        promptTok = Math.max(120, Math.ceil(msgText.length / 4));
        compTok = Math.max(30, Math.ceil(respText.length / 4));
      }
    }
    if (promptTok + compTok === 0) continue;

    let rawTs = parseTimestamp(req.timestamp || req.responseTimestamp, fallbackMs);
    if (rawTs > nowLimit) rawTs = fallbackMs || Date.now();

    const credits = Number(req.copilotCredits) || 0;
    const tokenUsd = computeTokenUsd(model, promptTok, compTok, 0, 0);
    const meteredUsd = credits > 0 ? credits * 0.01 : tokenUsd;

    events.push({
      agent: 'copilot',
      ts: rawTs,
      model,
      modelExplicit: Boolean(rawModel),
      inputTokens: promptTok,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: compTok,
      copilotCredits: credits,
      usd: tokenUsd,
      meteredUsd,
      project: projectKey
    });
  }
  return events;
}

function parseKiroSessionFile(content, filePath, fallbackMs) {
  const trimmed = String(content || '').trim();
  if (!trimmed) return [];
  if (trimmed.includes('\n{')) {
    return parseClaudeJsonl(trimmed, filePath, fallbackMs, 'claude-sonnet-4-5');
  }
  let doc;
  try { doc = JSON.parse(trimmed); } catch (_) { return []; }
  if (!doc || typeof doc !== 'object') return [];
  const msgs = Array.isArray(doc.history)
    ? doc.history
    : Array.isArray(doc.messages)
      ? doc.messages
      : Array.isArray(doc.transcript)
        ? doc.transcript
        : null;
  if (!msgs || msgs.length === 0) return [];

  const events = [];
  const projectKey = normalizeProjectLabel(doc.workspacePath || doc.cwd || path.basename(path.dirname(filePath)) || 'kiro-session');
  const sessionId = String(doc.sessionId || doc.id || path.basename(filePath));
  let pendingInChars = 0;

  for (let i = 0; i < msgs.length; i++) {
    const item = msgs[i];
    if (!item || typeof item !== 'object') continue;
    const m = item.message && typeof item.message === 'object' ? item.message : item;
    const usage = item.usage || m.usage;
    const rawModel = item.model || m.model || doc.model || '';
    const model = rawModel || 'claude-sonnet-4-5';
    const ts = parseTimestamp(item.timestamp || m.timestamp || doc.updatedAt || doc.createdAt, fallbackMs);

    if (usage && typeof usage === 'object') {
      const inTok = Number(usage.input_tokens || usage.inputTokens || usage.promptTokens) || 0;
      const crTok = Number(usage.cache_read_input_tokens || usage.cacheReadInputTokens || usage.cachedTokens) || 0;
      const cwTok = Number(usage.cache_creation_input_tokens || usage.cacheWriteInputTokens) || 0;
      const outTok = Number(usage.output_tokens || usage.outputTokens || usage.completionTokens) || 0;
      if (inTok + crTok + cwTok + outTok > 0) {
        const usd = computeTokenUsd(model, inTok, outTok, crTok, cwTok);
        events.push({
          agent: 'claude',
          dedupId: `kiro:${sessionId}:${m.id || item.id || i}`,
          ts,
          model,
          modelExplicit: Boolean(rawModel),
          inputTokens: inTok,
          cacheReadTokens: crTok,
          cacheWriteTokens: cwTok,
          outputTokens: outTok,
          usd,
          meteredUsd: usd,
          project: projectKey
        });
        pendingInChars = 0;
        continue;
      }
    }

    const role = String(m.role || item.role || item.type || '').toLowerCase();
    const bodyLen = JSON.stringify(m.content || item.content || m.text || '').length;
    if (role === 'user' || role === 'human') {
      pendingInChars += bodyLen;
    } else if ((role === 'assistant' || role === 'agent' || role === 'model') && bodyLen > 12) {
      const inTok = Math.max(40, Math.ceil(pendingInChars / 4));
      const outTok = Math.max(25, Math.ceil(bodyLen / 4));
      const usd = computeTokenUsd(model, inTok, outTok, 0, 0);
      events.push({
        agent: 'claude',
        dedupId: `kiro:${sessionId}:${m.id || item.id || i}`,
        ts,
        model,
        modelExplicit: Boolean(rawModel),
        inputTokens: inTok,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: outTok,
        usd,
        meteredUsd: usd,
        project: projectKey
      });
      pendingInChars = 0;
    }
  }
  return events;
}

async function collectAllTelemetryAsync(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const appData = options.appData || getAppDataRoot();
  const nowMs = options.nowMs || Date.now();

  const byAgent = { claude: [], gemini: [], codex: [], cursor: [], copilot: [] };
  const isJsonl = (n) => n.endsWith('.jsonl');
  const isJsonOrJsonl = (n) => n.endsWith('.jsonl') || n.endsWith('.json');

  // 1. Claude Code
  const claudeFiles = (
    await collectDirectSubfolderFilesAsync(path.join(homeDir, '.claude', 'projects'), '', isJsonl, nowMs)
  ).concat(await collectFlatFilesAsync(path.join(homeDir, '.claude', 'sessions'), isJsonl, nowMs));
  const rawClaude = [];
  for (const f of claudeFiles) {
    try { rawClaude.push(...parseClaudeJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs)); } catch (_) {}
  }
  const kiroSessionDirs = [
    path.join(appData, 'Code', 'User', 'globalStorage', 'kiro.kiro-for-vscode', 'workspace-sessions'),
    path.join(appData, 'Code', 'User', 'globalStorage', 'kiro.kiroagent', 'workspace-sessions'),
    path.join(appData, 'Code - Insiders', 'User', 'globalStorage', 'kiro.kiro-for-vscode', 'workspace-sessions'),
    path.join(appData, 'Kiro', 'User', 'globalStorage', 'kiro.kiroagent', 'workspace-sessions'),
    path.join(homeDir, '.kiro', 'sessions')
  ];
  const seenKiroRealPaths = new Set();
  for (const kDir of kiroSessionDirs) {
    for (const kf of await collectRecentFilesRecursiveAsync(kDir, isJsonOrJsonl, 3, nowMs)) {
      let realKey = kf.path;
      try { realKey = fs.realpathSync(kf.path); } catch (_) {}
      if (seenKiroRealPaths.has(realKey)) continue;
      seenKiroRealPaths.add(realKey);
      try { rawClaude.push(...parseKiroSessionFile(await readCappedUtf8Async(kf), kf.path, kf.mtimeMs)); } catch (_) {}
    }
  }
  byAgent.claude = deduplicateClaudeEvents(rawClaude);

  // 2. Gemini / Antigravity + Gemini CLI
  const brainDir = path.join(homeDir, '.gemini', 'antigravity', 'brain');
  for (const conv of await safeReadDirAsync(brainDir)) {
    if (!conv.isDirectory()) continue;
    const info = await statRecentFileAsync(
      path.join(brainDir, conv.name, '.system_generated', 'logs', 'transcript.jsonl'),
      nowMs
    );
    if (info) {
      try { byAgent.gemini.push(...parseAntigravityTranscript(await readCappedUtf8Async(info), info.path, info.mtimeMs)); } catch (_) {}
    }
  }
  for (const f of await collectDirectSubfolderFilesAsync(path.join(homeDir, '.gemini', 'tmp'), 'chats', isJsonOrJsonl, nowMs)) {
    try { byAgent.gemini.push(...parseGeminiCliJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs)); } catch (_) {}
  }

  // 3. OpenAI Codex
  for (const dir of [path.join(homeDir, '.codex', 'sessions'), path.join(homeDir, '.codex', 'archived_sessions')]) {
    for (const f of await collectRecentFilesRecursiveAsync(dir, isJsonl, 4, nowMs)) {
      try { byAgent.codex.push(...parseCodexJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs)); } catch (_) {}
    }
  }

  // 4. Cursor & Grok Build (desktop + ~/.grok CLI/TUI sessions)
  const cursorTranscripts = (
    await collectDirectSubfolderFilesAsync(path.join(homeDir, '.cursor', 'projects'), 'agent-transcripts', isJsonl, nowMs)
  )
    .concat(await collectDirectSubfolderFilesAsync(path.join(homeDir, '.grok', 'projects'), 'agent-transcripts', isJsonl, nowMs))
    .concat(await collectRecentFilesRecursiveAsync(path.join(homeDir, '.grok', 'sessions'), isJsonl, 3, nowMs));

  const seenCursorRealPaths = new Set();
  for (const f of cursorTranscripts) {
    let realKey = f.path;
    try { realKey = fs.realpathSync(f.path); } catch (_) {}
    if (seenCursorRealPaths.has(realKey)) continue;
    seenCursorRealPaths.add(realKey);
    try { byAgent.cursor.push(...parseCursorTranscript(await readCappedUtf8Async(f), f.path, f.mtimeMs)); } catch (_) {}
  }
  let cursorChats = [];
  for (const appSub of ['Cursor', 'Grok Build', 'Grok']) {
    cursorChats = cursorChats
      .concat(await collectFlatFilesAsync(path.join(appData, appSub, 'User', 'globalStorage', 'emptyWindowChatSessions'), isJsonOrJsonl, nowMs))
      .concat(await collectDirectSubfolderFilesAsync(path.join(appData, appSub, 'User', 'workspaceStorage'), 'chatSessions', isJsonOrJsonl, nowMs));
  }
  for (const f of cursorChats) {
    let realKey = f.path;
    try { realKey = fs.realpathSync(f.path); } catch (_) {}
    if (seenCursorRealPaths.has(realKey)) continue;
    seenCursorRealPaths.add(realKey);
    try {
      const evs = parseCopilotChatJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs);
      evs.forEach((e) => byAgent.cursor.push(Object.assign({}, e, { agent: 'cursor' })));
    } catch (_) {}
  }

  // 5. GitHub Copilot
  const copilotFiles = (
    await collectFlatFilesAsync(path.join(appData, 'Code', 'User', 'globalStorage', 'emptyWindowChatSessions'), isJsonOrJsonl, nowMs)
  )
    .concat(await collectDirectSubfolderFilesAsync(path.join(appData, 'Code', 'User', 'workspaceStorage'), 'chatSessions', isJsonOrJsonl, nowMs))
    .concat(await collectDirectSubfolderFilesAsync(path.join(appData, 'Code - Insiders', 'User', 'workspaceStorage'), 'chatSessions', isJsonOrJsonl, nowMs));
  for (const f of copilotFiles) {
    try { byAgent.copilot.push(...parseCopilotChatJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs)); } catch (_) {}
  }

  return byAgent;
}

function computeRolling5hWindow(sortedEvents, nowMs) {
  const lookbackStart = nowMs - LOOKBACK_5H_MS;
  let windowStart = null;
  for (let i = 0; i < sortedEvents.length; i++) {
    const ts = sortedEvents[i].ts;
    if (ts < lookbackStart || ts > nowMs + 60000) continue;
    if (windowStart === null || ts >= windowStart + FIVE_HOURS_MS) windowStart = ts;
  }
  if (windowStart !== null && nowMs < windowStart + FIVE_HOURS_MS) {
    const resetAt = windowStart + FIVE_HOURS_MS;
    return {
      active: true,
      windowStart,
      resetAt,
      resetsInMs: Math.max(0, resetAt - nowMs),
      events: sortedEvents.filter((e) => e.ts >= windowStart && e.ts <= resetAt)
    };
  }
  return { active: false, windowStart: null, resetAt: null, resetsInMs: 0, events: [] };
}

function computeMonthlyCycleWindow(sortedEvents, nowMs) {
  const d = new Date(nowMs);
  const cycleStart = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
  const nextReset = new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0, 0).getTime();
  const evs = sortedEvents.filter((e) => e.ts >= cycleStart && e.ts <= nowMs + 60000);
  return {
    active: evs.length > 0,
    windowStart: cycleStart,
    resetAt: nextReset,
    resetsInMs: Math.max(0, nextReset - nowMs),
    events: evs
  };
}

function prettifyModelName(rawModel) {
  const m = String(rawModel || '').trim();
  if (!m) return '';
  if (/opus[\s.-]*5[.-]6|5[.-]6[\s.-]*opus/i.test(m)) return 'Claude Opus 5.6';
  if (/sonnet[\s.-]*5[.-]6|5[.-]6[\s.-]*sonnet/i.test(m)) return 'Claude Sonnet 5.6';
  if (/opus/i.test(m)) return 'Claude Opus';
  if (/sonnet/i.test(m)) return 'Claude Sonnet';
  if (/haiku/i.test(m)) return 'Claude Haiku';
  if (/flash-lite/i.test(m)) return 'Flash-Lite';
  if (/flash|argon/i.test(m)) return 'Gemini Flash';
  if (/gemini|carbon|hydrogen/i.test(m)) return 'Gemini Pro';
  if (/codex/i.test(m)) return 'Codex';
  if (/\bo3\b/i.test(m)) return 'o3';
  if (/o4-mini/i.test(m)) return 'o4-mini';
  if (/gpt-4\.1/i.test(m)) return 'GPT-4.1';
  if (/gpt-4o/i.test(m)) return 'GPT-4o';
  if (/gpt-5|gpt-6/i.test(m)) return 'GPT';
  if (/grok/i.test(m)) return 'Grok';
  const cleaned = m
    .replace(/-\d{8}$/, '')
    .replace(/-(?:tiered-)?(?:xhigh|high|medium|low)$/i, '');
  return cleaned.length > 22 ? cleaned.slice(0, 22) : cleaned;
}

function computeTopModels(events, billingMode) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const byName = new Map();
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e || e.modelExplicit === false || !e.model) continue;
    if (String(e.model).toLowerCase() === 'cursor-auto') continue;
    const label = prettifyModelName(e.model);
    if (!label) continue;
    const val = billingMode === 'api'
      ? (e.meteredUsd !== undefined ? e.meteredUsd : (e.usd || 0))
      : (e.usd || 0);
    byName.set(label, (byName.get(label) || 0) + val);
  }
  return Array.from(byName.entries())
    .filter(([, usd]) => usd > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name, usd]) => ({ name, usd: Number(usd.toFixed(4)) }));
}

function sumMetrics(events) {
  let usd = 0, burnUsd = 0, meteredUsd = 0, tokens = 0, credits = 0;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const u = e.usd || 0;
    usd += u;
    burnUsd += e.burnUsd !== undefined ? e.burnUsd : u;
    meteredUsd += e.meteredUsd !== undefined ? e.meteredUsd : u;
    tokens += (e.inputTokens || 0) + (e.outputTokens || 0) + (e.cacheReadTokens || 0) + (e.cacheWriteTokens || 0);
    credits += e.copilotCredits || 0;
  }
  return { turns: events.length, usd, burnUsd, meteredUsd, tokens, credits };
}

function computeAgentSummary(agentDef, rawEvents, planCfg, calCfg, nowMs = Date.now()) {
  const sorted = rawEvents.slice().sort((a, b) => a.ts - b.ts);
  const quotaType = agentDef.quotaType || '5h';
  const startToday = new Date(nowMs);
  startToday.setHours(0, 0, 0, 0);

  const win = quotaType === 'monthly'
    ? computeMonthlyCycleWindow(sorted, nowMs)
    : computeRolling5hWindow(sorted, nowMs);

  const statsWindow = sumMetrics(win.events);
  const statsToday = sumMetrics(sorted.filter((e) => e.ts >= startToday.getTime()));
  const stats7d = sumMetrics(sorted.filter((e) => e.ts >= nowMs - SEVEN_DAYS_MS));
  const stats30d = sumMetrics(sorted.filter((e) => e.ts >= nowMs - THIRTY_DAYS_MS));

  const billingMode = planCfg && planCfg.billingMode === 'api' ? 'api' : 'subscription';
  const monthlyPrice = planCfg && Number.isFinite(Number(planCfg.monthlyPrice))
    ? Number(planCfg.monthlyPrice)
    : agentDef.defaultPrice;

  const cal = calCfg || {};
  const learnedCeilingUsd = Number.isFinite(Number(cal.learnedCeilingUsd)) && Number(cal.learnedCeilingUsd) > 0
    ? Number(cal.learnedCeilingUsd)
    : null;
  const hasExplicitBurnCeiling = Number.isFinite(Number(cal.learnedCeilingBurnUsd)) && Number(cal.learnedCeilingBurnUsd) > 0;
  const effectiveBurnCeiling = hasExplicitBurnCeiling ? Number(cal.learnedCeilingBurnUsd) : learnedCeilingUsd;

  let isCoolingDown = false;
  let remainingPct = null;
  let effectiveResetAt = win.resetAt;
  let effectiveResetsInMs = win.resetsInMs;

  if (cal.blockedUntilTs && nowMs < cal.blockedUntilTs) {
    isCoolingDown = true;
    remainingPct = 0;
    effectiveResetAt = cal.blockedUntilTs;
    effectiveResetsInMs = Math.max(0, cal.blockedUntilTs - nowMs);
  } else if (cal.manualSync && cal.manualSync.expiresAtTs && nowMs < cal.manualSync.expiresAtTs) {
    const sync = cal.manualSync;
    if (!effectiveResetAt) {
      effectiveResetAt = sync.expiresAtTs;
      effectiveResetsInMs = Math.max(0, sync.expiresAtTs - nowMs);
    }
    if (effectiveBurnCeiling !== null) {
      const extraMetrics = sumMetrics(sorted.filter((e) => e.ts > sync.atTs));
      const extraBurn = hasExplicitBurnCeiling ? extraMetrics.burnUsd : extraMetrics.usd;
      remainingPct = Math.max(0, Math.min(100, Math.round(sync.remainingPct - (extraBurn / effectiveBurnCeiling) * 100)));
    } else {
      remainingPct = Math.max(0, Math.min(100, Math.round(sync.remainingPct)));
    }
    if (remainingPct === 0) isCoolingDown = true;
  } else if (effectiveBurnCeiling !== null) {
    const winBurn = hasExplicitBurnCeiling ? statsWindow.burnUsd : statsWindow.usd;
    remainingPct = !win.active
      ? 100
      : Math.max(1, Math.min(100, Math.round(100 - (winBurn / effectiveBurnCeiling) * 100)));
  }

  const hasLogs = sorted.length > 0;
  const lastEventTs = hasLogs ? sorted[sorted.length - 1].ts : 0;
  const isCalibrated =
    learnedCeilingUsd !== null ||
    Boolean(cal.blockedUntilTs && nowMs < cal.blockedUntilTs) ||
    Boolean(cal.manualSync && cal.manualSync.expiresAtTs && nowMs < cal.manualSync.expiresAtTs);
  const isDetected = hasLogs || isCalibrated;

  const roiMultiple = isDetected && billingMode === 'subscription' && monthlyPrice > 0
    ? stats30d.usd / monthlyPrice
    : null;
  const topModels = computeTopModels(win.events, billingMode);

  return {
    id: agentDef.id,
    name: agentDef.name,
    label: agentDef.label || agentDef.name,
    short: agentDef.short,
    quotaType,
    hasLogs,
    isCalibrated,
    isDetected,
    lastEventTs,
    billingMode,
    monthlyPrice,
    roiMultiple,
    windowActive: win.active || Boolean(cal.blockedUntilTs && nowMs < cal.blockedUntilTs),
    windowStart: win.windowStart,
    resetAt: effectiveResetAt,
    resetsInMs: effectiveResetsInMs,
    isCoolingDown,
    learnedCeilingUsd,
    learnedCeilingBurnUsd: hasExplicitBurnCeiling ? Number(cal.learnedCeilingBurnUsd) : null,
    sharedPoolNote: (agentDef.id === 'codex' && billingMode === 'subscription')
      ? 'Shared ChatGPT + Codex subscription quota pool'
      : '',
    remainingPct,
    statsWindow,
    statsToday,
    stats7d,
    stats30d,
    topModels
  };
}

function selectActiveAgent(summaries, nowMs) {
  if (!Array.isArray(summaries) || summaries.length === 0) return null;
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const valid = summaries.filter(Boolean);

  const recent = valid.filter(
    (s) => s.lastEventTs > 0 && now - s.lastEventTs <= ACTIVE_RECENT_MS
  );
  if (recent.length > 0) {
    recent.sort((a, b) => b.lastEventTs - a.lastEventTs);
    return recent[0];
  }

  const open5h = valid.filter(
    (s) => s.isCoolingDown || (s.quotaType === '5h' && s.windowActive)
  );
  if (open5h.length > 0) {
    open5h.sort((a, b) => (b.lastEventTs || 0) - (a.lastEventTs || 0));
    return open5h[0];
  }

  return null;
}

function pickBestAvailableAgent(summaries, excludeAgentId) {
  if (!Array.isArray(summaries) || summaries.length === 0) return null;
  const installed = summaries.filter(
    (s) =>
      s &&
      !s.isCoolingDown &&
      Boolean(s.isDetected || s.hasLogs || s.isCalibrated) &&
      (!excludeAgentId || s.id !== excludeAgentId)
  );
  if (installed.length === 0) return null;
  const scored = installed.map((s) => {
    let score = 0;
    if (s.quotaType === '5h') score += 15;
    if (s.hasLogs || s.isCalibrated) score += 45;
    if (!s.windowActive) {
      score += 100;
    } else if (s.remainingPct !== null) {
      score += s.remainingPct * 0.95;
    } else {
      score += Math.max(20, 80 - s.statsWindow.turns * 1.5);
    }
    return { s, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].s;
}

async function getFullSnapshotAsync(options = {}) {
  const nowMs = options.nowMs || Date.now();
  const state = loadLocalState();
  const plans = state.plans || {};
  const cals = state.calibrations || {};
  const rawByAgent = await collectAllTelemetryAsync({
    nowMs,
    homeDir: options.homeDir,
    appData: options.appData
  });

  const summaries = AGENT_DEFS.map((def) =>
    computeAgentSummary(def, rawByAgent[def.id] || [], plans[def.id], cals[def.id], nowMs)
  );
  const activeAgent = selectActiveAgent(summaries, nowMs);
  const backupAgent = pickBestAvailableAgent(summaries, activeAgent ? activeAgent.id : null);
  const bestAgent = pickBestAvailableAgent(summaries);

  const orderedSummaries = [];
  if (activeAgent) orderedSummaries.push(activeAgent);
  for (let i = 0; i < summaries.length; i++) {
    const s = summaries[i];
    if (activeAgent && s.id === activeAgent.id) continue;
    if (s.isDetected) orderedSummaries.push(s);
  }
  for (let i = 0; i < summaries.length; i++) {
    const s = summaries[i];
    if (activeAgent && s.id === activeAgent.id) continue;
    if (!s.isDetected) orderedSummaries.push(s);
  }

  let totalSub30dValue = 0;
  let totalDetectedSubPrice = 0;
  let totalApi30dSpent = 0;
  for (let i = 0; i < summaries.length; i++) {
    const s = summaries[i];
    if (s.billingMode === 'api') {
      totalApi30dSpent += s.stats30d.meteredUsd;
    } else {
      totalSub30dValue += s.stats30d.usd;
      if (s.monthlyPrice > 0 && (s.hasLogs || s.isCalibrated)) {
        totalDetectedSubPrice += s.monthlyPrice;
      }
    }
  }
  const summary30d = {
    apiValueUsd: Number(totalSub30dValue.toFixed(4)),
    activeSubPriceUsd: totalDetectedSubPrice,
    roiMultiple: totalDetectedSubPrice > 0 ? Number((totalSub30dValue / totalDetectedSubPrice).toFixed(2)) : null,
    meteredApiUsd: Number(totalApi30dSpent.toFixed(4))
  };

  return {
    nowMs,
    summaries,
    orderedSummaries,
    activeAgent,
    backupAgent,
    bestAgent,
    summary30d,
    rawByAgent,
    state
  };
}

function computeProjectBreakdown(rawByAgent, days = 30, nowMs = Date.now()) {
  const cutoff = nowMs - Math.max(1, Number(days) || 30) * 24 * 60 * 60 * 1000;
  const map = new Map();

  for (const [agentId, events] of Object.entries(rawByAgent)) {
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.ts < cutoff) continue;
      const key = e.project || 'general';
      let row = map.get(key);
      if (!row) {
        row = { project: key, turns: 0, tokens: 0, apiValueUsd: 0, meteredUsd: 0, agents: new Set() };
        map.set(key, row);
      }
      row.turns += 1;
      row.tokens += (e.inputTokens || 0) + (e.outputTokens || 0) + (e.cacheReadTokens || 0) + (e.cacheWriteTokens || 0);
      row.apiValueUsd += e.usd || 0;
      row.meteredUsd += e.meteredUsd !== undefined ? e.meteredUsd : (e.usd || 0);
      row.agents.add(agentId);
    }
  }

  return Array.from(map.values())
    .map((r) => ({
      project: r.project,
      turns: r.turns,
      tokens: r.tokens,
      apiValueUsd: Number(r.apiValueUsd.toFixed(4)),
      meteredUsd: Number(r.meteredUsd.toFixed(4)),
      agents: Array.from(r.agents)
    }))
    .sort((a, b) => b.apiValueUsd - a.apiValueUsd);
}

function formatDuration(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const totalHours = Math.floor(totalMin / 60);
  if (totalHours >= 48) return `${Math.ceil(totalHours / 24)}d`;
  const m = totalMin % 60;
  return totalHours > 0 ? `${totalHours}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function formatUsd(val) {
  const n = Number(val) || 0;
  if (n === 0) return '$0.00';
  if (n < 0.01) return '<$0.01';
  return `$${n.toFixed(2)}`;
}

function formatTokens(num) {
  const n = Number(num) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

module.exports = {
  AGENT_DEFS,
  FIVE_HOURS_MS,
  ACTIVE_RECENT_MS,
  getRateForModel,
  computeTokenUsd,
  loadLocalState,
  saveLocalState,
  parseClaudeJsonl,
  getSubscriptionBurnMultiplier,
  computeSubscriptionBurnUsd,
  parseAntigravityTranscript,
  parseGeminiCliJsonl,
  parseCodexJsonl,
  parseCursorTranscript,
  parseCopilotChatJsonl,
  parseKiroSessionFile,
  prettifyModelName,
  computeTopModels,
  computeAgentSummary,
  selectActiveAgent,
  pickBestAvailableAgent,
  collectAllTelemetryAsync,
  getFullSnapshotAsync,
  computeProjectBreakdown,
  formatDuration,
  formatUsd,
  formatTokens
};
