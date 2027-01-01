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
const { execFile } = require('child_process');

const AGY_USAGE_TTL_MS = 5 * 60 * 1000;
const AGY_NEGATIVE_TTL_MS = 20 * 60 * 1000;
const AGY_PERSISTED_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const AGY_EXEC_TIMEOUT_MS = 25000;
const AGY_EXEC_MAX_BUFFER = 512 * 1024;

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

const EXTENSION_VERSION = '1.1.29';

const MODEL_PRICING = [
  { match: /opus-3|claude-3-opus|opus-4-[01]\b|claude-opus-4-202505/i, in: 15.0, out: 75.0, cacheRead: 1.5, cacheWrite: 18.75 },
  { match: /opus[\s.-]*4[.-][2-9]|claude[\s.-]*4[.-][2-9][\s.-]*opus|opus-4\b/i, in: 5.0, out: 25.0, cacheRead: 0.5, cacheWrite: 6.25 },
  { match: /opus-5|claude-opus-5|opus/i, in: 4.0, out: 20.0, cacheRead: 0.4, cacheWrite: 5.0 },
  { match: /haiku/i, in: 0.8, out: 4.0, cacheRead: 0.08, cacheWrite: 1.0 },
  { match: /sonnet[\s.-]*[34]|claude[\s.-]*(?:3(?:[.-][57])?|4(?:[.-]\d)?)[\s.-]*sonnet|claude-sonnet-[34]/i, in: 3.0, out: 15.0, cacheRead: 0.3, cacheWrite: 3.75 },
  { match: /sonnet-5|claude-sonnet-5|claude|sonnet/i, in: 2.0, out: 10.0, cacheRead: 0.2, cacheWrite: 2.5 },
  { match: /doubao.*(?:flash|lite|mini)/i, in: 0.05, out: 0.15, cacheRead: 0.015, cacheWrite: 0.05 },
  { match: /doubao.*(?:thinking|code|pro)/i, in: 0.55, out: 2.2, cacheRead: 0.11, cacheWrite: 0.55 },
  { match: /doubao|volces/i, in: 0.11, out: 0.28, cacheRead: 0.03, cacheWrite: 0.11 },
  { match: /hunyuan.*(?:t1|pro|reasoner)/i, in: 0.55, out: 2.2, cacheRead: 0.11, cacheWrite: 0.55 },
  { match: /hunyuan/i, in: 0.11, out: 0.28, cacheRead: 0.03, cacheWrite: 0.11 },
  { match: /(?:qwen|qoder).*(?:flash|turbo|lite|mini)/i, in: 0.1, out: 0.4, cacheRead: 0.025, cacheWrite: 0.1 },
  { match: /qwen|qoder/i, in: 0.4, out: 1.2, cacheRead: 0.1, cacheWrite: 0.4 },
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

function getAgyCacheFilePath() {
  return path.join(os.homedir(), '.config', 'prysky-quota', 'agy-cli-cache.json');
}

let agyCliQuotaMemoryCache = null;
let agyBgRefreshInFlight = false;

function clearAgyCliQuotaCache() {
  agyCliQuotaMemoryCache = null;
}

function extractJsonObjectFromStdout(rawStdout) {
  const text = String(rawStdout || '').trim();
  if (!text) return null;
  if (text[0] === '{') {
    try {
      return JSON.parse(text);
    } catch (_) {}
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1));
    } catch (_) {}
  }
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        return JSON.parse(line);
      } catch (_) {}
    }
  }
  return null;
}

function buildParsedAgyBucket(rawId, rawWindow, rawFraction, rawResetTime, nowMs) {
  const fracNum = Number(rawFraction);
  if (!Number.isFinite(fracNum)) return null;
  const remainingFraction = Math.max(0, Math.min(1, fracNum));
  const remainingPct = Math.max(0, Math.min(100, Math.round(remainingFraction * 100)));
  const winStr = String(rawWindow || '');
  const winKind = /week|7d/i.test(winStr)
    ? 'weekly'
    : /5h|five\s*hour|hour/i.test(winStr)
    ? '5h'
    : null;
  if (!winKind) return null;

  let resetAt = null;
  if (rawResetTime && typeof rawResetTime === 'string' && rawResetTime.trim()) {
    const parsedTs = Date.parse(rawResetTime.trim());
    if (Number.isFinite(parsedTs)) resetAt = parsedTs;
  } else if (typeof rawResetTime === 'number' && Number.isFinite(rawResetTime)) {
    resetAt = rawResetTime;
  }
  const resetsInMs = resetAt !== null ? Math.max(0, resetAt - nowMs) : 0;
  return {
    id: String(rawId || ''),
    window: winKind,
    remainingFraction,
    remainingPct,
    resetAt,
    resetsInMs
  };
}

function parseAgyUsageJsonOutput(rawStdout, nowMs = Date.now()) {
  const doc = extractJsonObjectFromStdout(rawStdout);
  if (!doc || typeof doc !== 'object' || doc.status !== 'SUCCESS') {
    return { ok: false, fetchedAt: nowMs };
  }

  let gemini5h = null;
  let geminiWeekly = null;
  let thirdParty5h = null;
  let thirdPartyWeekly = null;

  const groups =
    doc.command &&
    doc.command.data &&
    Array.isArray(doc.command.data.groups)
      ? doc.command.data.groups
      : [];

  for (let i = 0; i < groups.length; i++) {
    const grp = groups[i];
    if (!grp || typeof grp !== 'object') continue;
    const grpName = String(grp.name || '');
    const grpDesc = String(grp.description || '');
    const buckets = Array.isArray(grp.buckets) ? grp.buckets : [];

    for (let j = 0; j < buckets.length; j++) {
      const b = buckets[j];
      if (!b || typeof b !== 'object') continue;
      const bid = String(b.id || '');
      const bName = String(b.name || '');
      const rawWin = String(b.window || bName || bid);

      let pool = null;
      if (bid === 'gemini-5h' || bid === 'gemini-weekly') {
        pool = 'gemini';
      } else if (bid === '3p-5h' || bid === '3p-weekly') {
        pool = '3p';
      } else if (/^3p-|claude|gpt|\b3p\b|third/i.test(bid) || /claude|gpt|\b3p\b|third/i.test(grpName) || (!/gemini/i.test(grpName) && /claude|gpt/i.test(grpDesc))) {
        pool = '3p';
      } else if (/gemini/i.test(bid) || /gemini/i.test(grpName) || /gemini/i.test(grpDesc)) {
        pool = 'gemini';
      }
      if (!pool) continue;

      const rawFrac = b.remaining_fraction !== undefined ? b.remaining_fraction : b.remainingFraction;
      const rawReset = b.reset_time !== undefined ? b.reset_time : b.resetTime;
      const normWin = b.window === 'weekly' || b.window === '5h' ? b.window : rawWin;
      const parsedBucket = buildParsedAgyBucket(
        bid || `${pool}-${/week|7d/i.test(normWin) ? 'weekly' : '5h'}`,
        normWin,
        rawFrac,
        rawReset,
        nowMs
      );
      if (!parsedBucket) continue;

      if (pool === 'gemini' && parsedBucket.window === '5h') gemini5h = parsedBucket;
      else if (pool === 'gemini' && parsedBucket.window === 'weekly') geminiWeekly = parsedBucket;
      else if (pool === '3p' && parsedBucket.window === '5h') thirdParty5h = parsedBucket;
      else if (pool === '3p' && parsedBucket.window === 'weekly') thirdPartyWeekly = parsedBucket;
    }
  }

  if (
    !gemini5h &&
    !geminiWeekly &&
    !thirdParty5h &&
    !thirdPartyWeekly &&
    typeof doc.response === 'string' &&
    doc.response.trim()
  ) {
    const lines = doc.response.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = line.split('\t').map((c) => c.trim());
      if (cols.length < 3) continue;
      const grpName = cols[0];
      const limName = cols[1];
      const pctMatch = cols[2].match(/(\d+(?:\.\d+)?)\s*%/);
      if (!pctMatch) continue;
      const resetIso = cols[3] || '';
      const frac = Number(pctMatch[1]) / 100;
      const pool = /claude|gpt|\b3p\b|third/i.test(grpName)
        ? '3p'
        : /gemini/i.test(grpName)
        ? 'gemini'
        : null;
      if (!pool) continue;
      const winGuess = /week|7d/i.test(limName)
        ? 'weekly'
        : /5h|five\s*hour|hour/i.test(limName)
        ? '5h'
        : null;
      if (!winGuess) continue;
      const parsedBucket = buildParsedAgyBucket(`${pool}-${winGuess}`, winGuess, frac, resetIso, nowMs);
      if (!parsedBucket) continue;
      if (pool === 'gemini' && parsedBucket.window === '5h' && !gemini5h) gemini5h = parsedBucket;
      else if (pool === 'gemini' && parsedBucket.window === 'weekly' && !geminiWeekly) geminiWeekly = parsedBucket;
      else if (pool === '3p' && parsedBucket.window === '5h' && !thirdParty5h) thirdParty5h = parsedBucket;
      else if (pool === '3p' && parsedBucket.window === 'weekly' && !thirdPartyWeekly) thirdPartyWeekly = parsedBucket;
    }
  }

  if (!gemini5h && !geminiWeekly && !thirdParty5h && !thirdPartyWeekly) {
    return { ok: false, fetchedAt: nowMs };
  }

  return {
    ok: true,
    fetchedAt: nowMs,
    gemini5h,
    geminiWeekly,
    thirdParty5h,
    thirdPartyWeekly
  };
}

function resolveAgyCliCandidates(homeDir = os.homedir(), platform = process.platform, env = process.env) {
  const safeHome = homeDir || os.homedir();
  if (platform === 'win32') {
    const localAppData = (env && env.LOCALAPPDATA) || path.join(safeHome, 'AppData', 'Local');
    return [
      path.join(safeHome, '.gemini', 'bin', 'agy.exe'),
      path.join(localAppData, 'Programs', 'antigravity', 'resources', 'bin', 'agy.exe'),
      'agy.exe',
      'agy'
    ];
  }
  return [
    path.join(safeHome, '.gemini', 'bin', 'agy'),
    path.join(safeHome, '.local', 'bin', 'agy'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
    'agy'
  ];
}

async function findExistingAgyBinaryAsync(homeDir = os.homedir(), platform = process.platform, env = process.env) {
  const candidates = resolveAgyCliCandidates(homeDir, platform, env);
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!path.isAbsolute(c)) continue;
    try {
      const st = await fsp.stat(c);
      if (st && st.isFile()) return c;
    } catch (_) {}
  }
  return null;
}

function defaultExecAgyRunner(binPath, args, unrefChild) {
  return new Promise((resolve) => {
    try {
      const child = execFile(
        binPath,
        args,
        {
          encoding: 'utf8',
          timeout: AGY_EXEC_TIMEOUT_MS,
          maxBuffer: AGY_EXEC_MAX_BUFFER,
          windowsHide: true
        },
        (error, stdout, stderr) => {
          resolve({
            error: error || null,
            stdout: typeof stdout === 'string' ? stdout : String(stdout || ''),
            stderr: typeof stderr === 'string' ? stderr : String(stderr || '')
          });
        }
      );
      if (unrefChild && child && typeof child.unref === 'function') {
        child.unref();
      }
    } catch (err) {
      resolve({ error: err, stdout: '', stderr: '' });
    }
  });
}

async function collectAgyCliQuotaAsync(options = {}) {
  const safeOpts = options && typeof options === 'object' ? options : {};
  const nowMs = Number.isFinite(Number(safeOpts.nowMs)) ? Number(safeOpts.nowMs) : Date.now();
  const forceRefresh = Boolean(safeOpts.forceRefresh);
  const homeDir = safeOpts.homeDir || os.homedir();
  const platform = safeOpts.platform || process.platform;
  const env = safeOpts.env || process.env;
  const runner = typeof safeOpts.runner === 'function' ? safeOpts.runner : defaultExecAgyRunner;

  if (
    !forceRefresh &&
    agyCliQuotaMemoryCache &&
    agyCliQuotaMemoryCache.homeDir === homeDir &&
    agyCliQuotaMemoryCache.runner === runner &&
    nowMs >= agyCliQuotaMemoryCache.fetchedAt &&
    nowMs - agyCliQuotaMemoryCache.fetchedAt < agyCliQuotaMemoryCache.ttlMs
  ) {
    return agyCliQuotaMemoryCache.result;
  }

  const allCandidates = resolveAgyCliCandidates(homeDir, platform, env);
  const existingAbs = [];
  const bareNames = [];
  for (let i = 0; i < allCandidates.length; i++) {
    const c = allCandidates[i];
    if (path.isAbsolute(c)) {
      try {
        const st = await fsp.stat(c);
        if (st && st.isFile()) existingAbs.push(c);
      } catch (_) {}
    } else {
      bareNames.push(c);
    }
  }

  const toTry = existingAbs.concat(bareNames);
  let finalResult = { ok: false, fetchedAt: nowMs };

  for (let i = 0; i < toTry.length; i++) {
    const binPath = toTry[i];
    let runOut;
    try {
      const rawRes =
        runner === defaultExecAgyRunner
          ? await runner(binPath, ['usage', '--json'], Boolean(safeOpts.unrefChild))
          : await runner(binPath, ['usage', '--json']);
      if (typeof rawRes === 'string') {
        runOut = { error: null, stdout: rawRes, stderr: '' };
      } else if (rawRes && typeof rawRes === 'object') {
        runOut = {
          error: rawRes.error || null,
          stdout: typeof rawRes.stdout === 'string' ? rawRes.stdout : String(rawRes.stdout || ''),
          stderr: typeof rawRes.stderr === 'string' ? rawRes.stderr : String(rawRes.stderr || '')
        };
      } else {
        runOut = { error: null, stdout: '', stderr: '' };
      }
    } catch (err) {
      runOut = {
        error: err,
        stdout: err && typeof err.stdout === 'string' ? err.stdout : '',
        stderr: err && typeof err.stderr === 'string' ? err.stderr : ''
      };
    }

    const parsed = parseAgyUsageJsonOutput(runOut.stdout, nowMs);
    if (parsed.ok) {
      finalResult = Object.assign({}, parsed, { binaryPath: binPath });
      agyCliQuotaMemoryCache = {
        homeDir,
        runner,
        fetchedAt: nowMs,
        ttlMs: AGY_USAGE_TTL_MS,
        result: finalResult
      };
      return finalResult;
    }

    const doc = extractJsonObjectFromStdout(runOut.stdout);
    if (doc && typeof doc === 'object' && doc.status && doc.status !== 'SUCCESS') {
      break;
    }

    const errCode = runOut.error && runOut.error.code;
    if (errCode === 'ENOENT' || errCode === 'EACCES') {
      continue;
    }
    if (runOut.error && (runOut.error.killed || errCode === 'ETIMEDOUT')) {
      break;
    }
    if (path.isAbsolute(binPath)) {
      break;
    }
  }

  agyCliQuotaMemoryCache = {
    homeDir,
    runner,
    fetchedAt: nowMs,
    ttlMs: AGY_NEGATIVE_TTL_MS,
    result: finalResult
  };
  return finalResult;
}

function normalizeAgyBucketForNow(bucket, nowMs) {
  if (!bucket || typeof bucket !== 'object') return null;
  const rawPct = Number(bucket.remainingPct);
  const rawFrac =
    bucket.remainingFraction !== undefined
      ? Number(bucket.remainingFraction)
      : Number.isFinite(rawPct)
      ? rawPct / 100
      : NaN;
  if (!Number.isFinite(rawPct) && !Number.isFinite(rawFrac)) return null;
  const basePct = Number.isFinite(rawPct)
    ? Math.max(0, Math.min(100, Math.round(rawPct)))
    : Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, rawFrac)) * 100)));
  const baseFrac = Number.isFinite(rawFrac)
    ? Math.max(0, Math.min(1, rawFrac))
    : basePct / 100;
  const resetAt =
    bucket.resetAt !== null &&
    bucket.resetAt !== undefined &&
    Number.isFinite(Number(bucket.resetAt))
      ? Number(bucket.resetAt)
      : null;
  const winKind = bucket.window === 'weekly' ? 'weekly' : '5h';

  if (resetAt !== null && nowMs >= resetAt) {
    return {
      id: String(bucket.id || ''),
      window: winKind,
      remainingFraction: 1,
      remainingPct: 100,
      effectiveRemainingPct: 100,
      resetAt: null,
      resetsInMs: 0,
      expired: true
    };
  }

  return {
    id: String(bucket.id || ''),
    window: winKind,
    remainingFraction: baseFrac,
    remainingPct: basePct,
    effectiveRemainingPct: basePct,
    resetAt,
    resetsInMs: resetAt !== null ? Math.max(0, resetAt - nowMs) : 0,
    expired: false
  };
}

function isPersistedAgyQuotaUsable(snap, nowMs) {
  if (!snap || typeof snap !== 'object' || snap.ok !== true) return false;
  const fetchedAt = Number(snap.fetchedAt);
  if (!Number.isFinite(fetchedAt)) return false;
  if (nowMs - fetchedAt > AGY_PERSISTED_MAX_AGE_MS || fetchedAt > nowMs + 60000) return false;
  const buckets = [snap.gemini5h, snap.geminiWeekly, snap.thirdParty5h, snap.thirdPartyWeekly].filter(
    (b) => b && typeof b === 'object'
  );
  if (buckets.length === 0) return false;
  return buckets.some((b) => !b.resetAt || Number(b.resetAt) > nowMs);
}

async function readDiskAgyCacheAsync() {
  try {
    const raw = await fsp.readFile(getAgyCacheFilePath(), 'utf8');
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

async function writeDiskAgyCacheAsync(snap) {
  try {
    const p = getAgyCacheFilePath();
    await fsp.mkdir(path.dirname(p), { recursive: true });
    await fsp.writeFile(p, JSON.stringify(snap, null, 2) + '\n', 'utf8');
  } catch (_) {}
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

    const rawModelStr =
      typeof obj.model === 'string'
        ? obj.model.trim()
        : obj.model && typeof obj.model === 'object'
        ? String(obj.model.id || obj.model.name || '').trim()
        : '';
    const model = rawModelStr || 'gemini-3-pro';
    const rawBucketVal =
      obj.quota_bucket ||
      (obj.model && typeof obj.model === 'object' && (obj.model.quota_bucket || obj.model.quotaBucket)) ||
      obj.quotaBucket ||
      '';
    const rawBucket = typeof rawBucketVal === 'string' ? rawBucketVal.trim() : '';
    const quotaBucket = /3p|third|claude|gpt/i.test(rawBucket)
      ? '3p'
      : /gemini/i.test(rawBucket)
      ? 'gemini'
      : null;
    const ts = parseTimestamp(obj.created_at || obj.timestamp, fallbackMs);
    const usd = computeTokenUsd(model, inTok, outTok, crTok, cwTok);
    const ev = {
      agent: 'gemini',
      ts,
      model,
      modelExplicit: Boolean(rawModelStr),
      inputTokens: inTok,
      cacheReadTokens: crTok,
      cacheWriteTokens: cwTok,
      outputTokens: outTok,
      usd,
      meteredUsd: usd,
      project: detectedWorkspace || convId
    };
    if (quotaBucket) {
      ev.quotaBucket = quotaBucket;
    }
    events.push(ev);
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
      sourceIde: 'copilot',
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

function parseWorkbuddyTimestamp(raw, fallbackMs) {
  const fb = typeof fallbackMs === 'number' && Number.isFinite(fallbackMs) ? fallbackMs : Date.now();
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return fb;
    if (/^\d+(?:\.\d+)?$/.test(s)) {
      const num = Number(s);
      if (Number.isFinite(num) && num > 0) {
        return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
      }
    }
    const localMatch = s.match(
      /^(\d{4})[-/](\d{2})[-/](\d{2})[T\s](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:?\d{2})?$/
    );
    if (localMatch) {
      if (localMatch[8]) {
        const isoNorm =
          `${localMatch[1]}-${localMatch[2]}-${localMatch[3]}T${localMatch[4]}:${localMatch[5]}:${localMatch[6]}` +
          (localMatch[7] ? `.${localMatch[7].slice(0, 3).padEnd(3, '0')}` : '') +
          localMatch[8];
        const pIso = Date.parse(isoNorm);
        if (!Number.isNaN(pIso)) return pIso;
      } else {
        const msPart = localMatch[7] ? Number(localMatch[7].slice(0, 3).padEnd(3, '0')) : 0;
        const dt = new Date(
          Number(localMatch[1]),
          Number(localMatch[2]) - 1,
          Number(localMatch[3]),
          Number(localMatch[4]),
          Number(localMatch[5]),
          Number(localMatch[6]),
          msPart
        ).getTime();
        if (Number.isFinite(dt)) return dt;
      }
    }
    const parsed = Date.parse(s);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fb;
}

function pickNullishValue(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (let i = 0; i < keys.length; i++) {
    const v = obj[keys[i]];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function extractWorkbuddyUsageCounts(u) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) return null;
  const rawIn = pickNullishValue(u, [
    'totalInputTokens',
    'inputTokens',
    'input_tokens',
    'promptTokens',
    'prompt_tokens'
  ]);
  const rawOut = pickNullishValue(u, [
    'totalOutputTokens',
    'outputTokens',
    'output_tokens',
    'completionTokens',
    'completion_tokens'
  ]);
  const rawCache = pickNullishValue(u, [
    'cachedTokens',
    'cacheReadTokens',
    'cache_read_tokens',
    'cacheTokens'
  ]);
  const rawTotal = pickNullishValue(u, ['totalTokens', 'total_tokens']);
  if (rawIn === undefined && rawOut === undefined && rawTotal === undefined) {
    return null;
  }
  let input = Math.max(0, Number(rawIn) || 0);
  const output = Math.max(0, Number(rawOut) || 0);
  const cacheRead = Math.max(0, Number(rawCache) || 0);
  const total = Math.max(0, Number(rawTotal) || 0);
  if (input === 0 && output === 0 && total > 0) {
    input = total;
  }
  if (input === 0 && output === 0 && cacheRead === 0) {
    return null;
  }
  const effectiveTotal = total > 0 ? total : input + output + cacheRead;
  return { input, output, cacheRead, total: effectiveTotal };
}

function deriveWorkbuddyProjectKey(filePath) {
  const safePath = String(filePath || '');
  const parts = safePath.split(/[\\/]/).filter(Boolean);
  const projIdx = parts.lastIndexOf('projects');
  if (projIdx >= 0 && parts[projIdx + 1] && !/\.(?:jsonl?|log)$/i.test(parts[projIdx + 1])) {
    return normalizeProjectLabel(parts[projIdx + 1]);
  }
  const traceIdx = parts.lastIndexOf('traces');
  if (traceIdx >= 0 && parts[traceIdx + 1] && !/\.(?:jsonl?|log)$/i.test(parts[traceIdx + 1])) {
    return normalizeProjectLabel(parts[traceIdx + 1]);
  }
  const parent = path.basename(path.dirname(safePath));
  if (parent && !/^(?:traces|projects|vscode|logs|\.workbuddy)$/i.test(parent)) {
    return normalizeProjectLabel(parent);
  }
  return 'workbuddy';
}

function collectInnermostWorkbuddyUsages(node, depth, parentMeta) {
  if (!node || typeof node !== 'object' || depth > 6) return [];
  if (Array.isArray(node)) {
    let out = [];
    for (let i = 0; i < node.length; i++) {
      const child = node[i];
      if (child && typeof child === 'object') {
        const found = collectInnermostWorkbuddyUsages(child, depth + 1, parentMeta);
        if (found.length > 0) out = out.concat(found);
      }
    }
    return out;
  }

  const rawModel = pickNullishValue(node, ['model', 'modelName', 'model_name']);
  const rawTs = pickNullishValue(node, ['timestamp', 'createdAt', 'requestTime', 'time', 'ts']);
  const rawReqId = pickNullishValue(node, ['requestId', 'request_id', 'reqId']);
  const meta = {
    model:
      typeof rawModel === 'string' && rawModel.trim()
        ? rawModel.trim()
        : parentMeta.model,
    tsRaw: rawTs !== undefined && rawTs !== '' ? rawTs : parentMeta.tsRaw,
    requestId:
      (typeof rawReqId === 'string' && rawReqId.trim()) ||
      (typeof rawReqId === 'number' && Number.isFinite(rawReqId))
        ? String(rawReqId).trim()
        : parentMeta.requestId
  };

  let nonUsageDescendants = [];
  const keys = Object.keys(node);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (
      k === 'usage' ||
      k === 'prompt_tokens_details' ||
      k === 'completion_tokens_details' ||
      k === 'input_tokens_details' ||
      k === 'output_tokens_details'
    ) {
      continue;
    }
    const val = node[k];
    if (val && typeof val === 'object') {
      const sub = collectInnermostWorkbuddyUsages(val, depth + 1, meta);
      if (sub.length > 0) nonUsageDescendants = nonUsageDescendants.concat(sub);
    }
  }
  if (nonUsageDescendants.length > 0) {
    return nonUsageDescendants;
  }

  if (node.usage && typeof node.usage === 'object') {
    const usageCandidates = collectInnermostWorkbuddyUsages(node.usage, depth + 1, meta);
    if (usageCandidates.length > 0) return usageCandidates;
  }

  const counts = extractWorkbuddyUsageCounts(node);
  if (counts) {
    return [{ counts, meta }];
  }
  return [];
}

function parseWorkbuddyTraceJsonl(content, filePath, nowMs) {
  const text = String(content || '').trim();
  if (!text) return [];
  const fallbackMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const projectKey = deriveWorkbuddyProjectKey(filePath);
  const rawLines = text.split(/\r?\n/);
  const parsedRoots = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line || (line[0] !== '{' && line[0] !== '[')) continue;
    try {
      const obj = JSON.parse(line);
      if (Array.isArray(obj)) {
        for (let j = 0; j < obj.length; j++) {
          if (obj[j] && typeof obj[j] === 'object') parsedRoots.push(obj[j]);
        }
      } else if (obj && typeof obj === 'object') {
        parsedRoots.push(obj);
      }
    } catch (_) {}
  }

  if (parsedRoots.length === 0 && (text[0] === '{' || text[0] === '[')) {
    try {
      const doc = JSON.parse(text);
      if (Array.isArray(doc)) {
        for (let j = 0; j < doc.length; j++) {
          if (doc[j] && typeof doc[j] === 'object') parsedRoots.push(doc[j]);
        }
      } else if (doc && typeof doc === 'object') {
        parsedRoots.push(doc);
      }
    } catch (_) {}
  }

  const events = [];
  const seenKeys = new Set();
  const emptyMeta = { model: '', tsRaw: undefined, requestId: '' };

  for (let i = 0; i < parsedRoots.length; i++) {
    const candidates = collectInnermostWorkbuddyUsages(parsedRoots[i], 0, emptyMeta);
    for (let j = 0; j < candidates.length; j++) {
      const { counts, meta } = candidates[j];
      const modelExplicit = Boolean(meta.model);
      const model = meta.model || 'hunyuan-turbos';
      const ts = parseWorkbuddyTimestamp(meta.tsRaw, fallbackMs);
      const requestId = meta.requestId || '';
      const dedupKey = `${requestId}|${ts}|${model}|${counts.total}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);
      const usd = computeTokenUsd(model, counts.input, counts.output, counts.cacheRead, 0);
      events.push({
        agent: 'copilot',
        sourceIde: 'workbuddy',
        requestId,
        ts,
        model,
        modelExplicit,
        inputTokens: counts.input,
        cacheReadTokens: counts.cacheRead,
        cacheWriteTokens: 0,
        outputTokens: counts.output,
        copilotCredits: 0,
        usd,
        meteredUsd: usd,
        project: projectKey
      });
    }
  }
  return events;
}

function extractBalancedJsonAfterUsage(line) {
  const m = /usage["']?\s*[:=]\s*\{/i.exec(line);
  if (!m) return null;
  const startBrace = line.indexOf('{', m.index);
  if (startBrace < 0) return null;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startBrace; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(line.slice(startBrace, i + 1));
        } catch (_) {
          return null;
        }
      }
    }
  }
  return null;
}

function parseWorkbuddyVscodeLog(content, filePath, nowMs) {
  const text = String(content || '');
  if (!text.trim()) return [];
  const fallbackMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const projectKey = deriveWorkbuddyProjectKey(filePath);
  const lines = text.split(/\r?\n/);
  const byRequestId = new Map();
  const anonEvents = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !/usage/i.test(line)) continue;
    const usageObj = extractBalancedJsonAfterUsage(line);
    if (!usageObj) continue;
    const counts = extractWorkbuddyUsageCounts(usageObj);
    if (!counts) continue;

    const tsMatch = line.match(
      /\[?(\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)\]?/
    );
    const tsRaw =
      (tsMatch && tsMatch[1]) ||
      pickNullishValue(usageObj, ['timestamp', 'createdAt', 'requestTime', 'time', 'ts']);
    const ts = parseWorkbuddyTimestamp(tsRaw, fallbackMs);

    let reqId = '';
    const rawUsageReq = pickNullishValue(usageObj, ['requestId', 'request_id', 'reqId']);
    if (rawUsageReq !== undefined && String(rawUsageReq).trim()) {
      reqId = String(rawUsageReq).trim();
    } else {
      const reqMatch = line.match(/(?:requestId|request_id|reqId)["']?\s*[:=]\s*["']?([A-Za-z0-9_.:-]+)["']?/i);
      if (reqMatch && reqMatch[1]) {
        reqId = reqMatch[1].replace(/[.,;:]+$/, '');
      }
    }

    let rawModel = '';
    const usageModel = pickNullishValue(usageObj, ['model', 'modelName', 'model_name']);
    if (typeof usageModel === 'string' && usageModel.trim()) {
      rawModel = usageModel.trim();
    } else {
      const modelMatch = line.match(/(?:modelName|model_name|model)["']?\s*[:=]\s*["']?([A-Za-z0-9_./-]+)["']?/i);
      if (modelMatch && modelMatch[1]) {
        rawModel = modelMatch[1].replace(/[.,;:]+$/, '');
      }
    }
    const modelExplicit = Boolean(rawModel);
    const model = rawModel || 'hunyuan-turbos';
    const usd = computeTokenUsd(model, counts.input, counts.output, counts.cacheRead, 0);

    const ev = {
      agent: 'copilot',
      sourceIde: 'workbuddy',
      requestId: reqId,
      ts,
      model,
      modelExplicit,
      inputTokens: counts.input,
      cacheReadTokens: counts.cacheRead,
      cacheWriteTokens: 0,
      outputTokens: counts.output,
      copilotCredits: 0,
      usd,
      meteredUsd: usd,
      project: projectKey
    };

    if (reqId) {
      if (byRequestId.has(reqId)) byRequestId.delete(reqId);
      byRequestId.set(reqId, ev);
    } else {
      anonEvents.push(ev);
    }
  }

  return Array.from(byRequestId.values()).concat(anonEvents);
}

const QODER_CREDENTIAL_PATH_RE =
  /(?:^|[\\/._-])(oauth|auth|tokens?|secrets?|credentials?|cookies?|apikeys?|keys?|logins?)(?:[\\/._-]|$)/i;

function isQoderCredentialPath(filePath) {
  const raw = String(filePath || '');
  if (!raw) return false;
  const base = path.basename(raw);
  if (QODER_CREDENTIAL_PATH_RE.test(base)) return true;
  const norm = raw.replace(/\\/g, '/');
  const qIdx = norm.toLowerCase().lastIndexOf('/.qoder/');
  if (qIdx >= 0) {
    return QODER_CREDENTIAL_PATH_RE.test(norm.slice(qIdx + '/.qoder/'.length));
  }
  const parentName = path.basename(path.dirname(raw));
  if (parentName && QODER_CREDENTIAL_PATH_RE.test(parentName)) return true;
  return false;
}

async function collectQoderSessionFilesAsync(rootDir, maxDepth, nowMs) {
  const results = [];
  async function walk(currentDir, depth) {
    if (depth > maxDepth) return;
    const entries = await safeReadDirAsync(currentDir);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry || !entry.name) continue;
      if (QODER_CREDENTIAL_PATH_RE.test(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        await walk(fullPath, depth + 1);
      } else if (
        entry.isFile() &&
        (entry.name.endsWith('.jsonl') || entry.name.endsWith('.json')) &&
        !isQoderCredentialPath(fullPath)
      ) {
        const info = await statRecentFileAsync(fullPath, nowMs);
        if (info) results.push(info);
      }
    }
  }
  await walk(rootDir, 0);
  return results;
}

function deriveQoderProjectKey(filePath, explicitProj) {
  if (typeof explicitProj === 'string' && explicitProj.trim()) {
    return normalizeProjectLabel(explicitProj.trim());
  }
  const safePath = String(filePath || '');
  const parts = safePath.split(/[\\/]/).filter(Boolean);
  const projIdx = parts.lastIndexOf('projects');
  if (projIdx >= 0 && parts[projIdx + 1] && !/\.(?:jsonl?|log)$/i.test(parts[projIdx + 1])) {
    return normalizeProjectLabel(parts[projIdx + 1]);
  }
  const sessIdx = parts.lastIndexOf('sessions');
  if (sessIdx >= 0 && parts[sessIdx + 1] && !/\.(?:jsonl?|log)$/i.test(parts[sessIdx + 1])) {
    return normalizeProjectLabel(parts[sessIdx + 1]);
  }
  const parent = path.basename(path.dirname(safePath));
  if (parent && !/^(?:projects|sessions|\.qoder)$/i.test(parent)) {
    return normalizeProjectLabel(parent);
  }
  return 'qoder';
}

function extractQoderTurnUsage(turnObj) {
  if (!turnObj || typeof turnObj !== 'object' || Array.isArray(turnObj)) return null;
  const msg = turnObj.message && typeof turnObj.message === 'object' ? turnObj.message : null;
  const resp = turnObj.response && typeof turnObj.response === 'object' ? turnObj.response : null;
  const resObj = turnObj.result && typeof turnObj.result === 'object' ? turnObj.result : null;
  const u =
    (turnObj.usage && typeof turnObj.usage === 'object' && turnObj.usage) ||
    (msg && msg.usage && typeof msg.usage === 'object' && msg.usage) ||
    (resp && resp.usage && typeof resp.usage === 'object' && resp.usage) ||
    (resObj && resObj.usage && typeof resObj.usage === 'object' && resObj.usage) ||
    (turnObj.tokenUsage && typeof turnObj.tokenUsage === 'object' && turnObj.tokenUsage) ||
    (turnObj.token_usage && typeof turnObj.token_usage === 'object' && turnObj.token_usage) ||
    (turnObj.tokens && typeof turnObj.tokens === 'object' && turnObj.tokens) ||
    turnObj;

  const rawIn = pickNullishValue(u, [
    'input_tokens',
    'prompt_tokens',
    'inputTokens',
    'promptTokens',
    'totalInputTokens'
  ]);
  const rawOut = pickNullishValue(u, [
    'output_tokens',
    'completion_tokens',
    'outputTokens',
    'completionTokens',
    'totalOutputTokens'
  ]);
  let rawCacheRead = pickNullishValue(u, [
    'cache_read_input_tokens',
    'cached_tokens',
    'cacheReadInputTokens',
    'cacheReadTokens',
    'cache_read_tokens',
    'cacheTokens'
  ]);
  if (
    rawCacheRead === undefined &&
    u.prompt_tokens_details &&
    typeof u.prompt_tokens_details === 'object'
  ) {
    rawCacheRead = pickNullishValue(u.prompt_tokens_details, ['cached_tokens', 'cache_read_tokens']);
  }
  const rawCacheWrite = pickNullishValue(u, [
    'cache_creation_input_tokens',
    'cacheWriteInputTokens',
    'cache_write_tokens'
  ]);
  const rawTotal = pickNullishValue(u, ['total_tokens', 'totalTokens']);

  if (
    rawIn === undefined &&
    rawOut === undefined &&
    rawCacheRead === undefined &&
    rawCacheWrite === undefined &&
    rawTotal === undefined
  ) {
    return null;
  }

  let inTok = Math.max(0, Number(rawIn) || 0);
  const outTok = Math.max(0, Number(rawOut) || 0);
  const crTok = Math.max(0, Number(rawCacheRead) || 0);
  const cwTok = Math.max(0, Number(rawCacheWrite) || 0);
  const totTok = Math.max(0, Number(rawTotal) || 0);

  if (inTok === 0 && outTok === 0 && crTok === 0 && cwTok === 0) {
    if (totTok > 0) {
      inTok = totTok;
    } else {
      return null;
    }
  }
  return { inTok, outTok, crTok, cwTok };
}

function unwrapModelString(rawModel) {
  if (typeof rawModel === 'string') return rawModel.trim();
  if (rawModel && typeof rawModel === 'object') {
    return String(rawModel.id || rawModel.name || '').trim();
  }
  return '';
}

function parseQoderSessionFile(content, filePath, nowMs) {
  if (isQoderCredentialPath(filePath)) return [];
  const text = String(content || '').trim();
  if (!text) return [];
  const fallbackMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();

  const turnRecords = [];
  let docDefaultModel = '';
  let docProject = '';
  let docTimestamp = undefined;

  const pushTurnCandidate = (item, allowRootId) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const counts = extractQoderTurnUsage(item);
    if (!counts) return;
    const msg = item.message && typeof item.message === 'object' ? item.message : null;
    const rawReqId = pickNullishValue(item, [
      'requestId',
      'request_id',
      'reqId',
      'messageId',
      'message_id'
    ]);
    const fallbackId =
      rawReqId !== undefined
        ? rawReqId
        : (msg && pickNullishValue(msg, ['id', 'message_id', 'requestId'])) !== undefined
        ? pickNullishValue(msg, ['id', 'message_id', 'requestId'])
        : allowRootId
        ? pickNullishValue(item, ['id', 'uuid'])
        : undefined;
    const reqId =
      (typeof fallbackId === 'string' && fallbackId.trim()) ||
      (typeof fallbackId === 'number' && Number.isFinite(fallbackId))
        ? String(fallbackId).trim()
        : '';

    const rawModelCandidate =
      item.model ||
      (msg && msg.model) ||
      item.modelId ||
      item.model_name ||
      item.modelName ||
      docDefaultModel ||
      '';
    const rawModelStr = unwrapModelString(rawModelCandidate);
    const modelExplicit = Boolean(rawModelStr);
    const model = rawModelStr || 'qwen-coder-plus';
    const rawTs =
      pickNullishValue(item, ['timestamp', 'created_at', 'createdAt', 'updatedAt', 'time', 'ts']) ||
      (msg && pickNullishValue(msg, ['timestamp', 'created_at', 'createdAt'])) ||
      docTimestamp;
    const ts = parseWorkbuddyTimestamp(rawTs, fallbackMs);
    const project = deriveQoderProjectKey(
      filePath,
      item.cwd || item.workspacePath || item.projectPath || docProject
    );
    const usd = computeTokenUsd(model, counts.inTok, counts.outTok, counts.crTok, counts.cwTok);

    turnRecords.push({
      agent: 'copilot',
      sourceIde: 'qoder',
      requestId: reqId,
      dedupId: reqId || null,
      ts,
      model,
      modelExplicit,
      inputTokens: counts.inTok,
      cacheReadTokens: counts.crTok,
      cacheWriteTokens: counts.cwTok,
      outputTokens: counts.outTok,
      copilotCredits: 0,
      usd,
      meteredUsd: usd,
      project
    });
  };

  let parsedFullJson = false;
  if ((text[0] === '{' || text[0] === '[') && !text.includes('\n{')) {
    try {
      const doc = JSON.parse(text);
      parsedFullJson = true;
      if (Array.isArray(doc)) {
        for (let i = 0; i < doc.length; i++) pushTurnCandidate(doc[i], true);
      } else if (doc && typeof doc === 'object') {
        docDefaultModel = unwrapModelString(doc.model || doc.modelId || doc.modelName || '');
        docProject = String(doc.cwd || doc.workspacePath || doc.projectPath || '').trim();
        docTimestamp = pickNullishValue(doc, ['updatedAt', 'createdAt', 'timestamp', 'ts']);
        const turnArr =
          (Array.isArray(doc.turns) && doc.turns) ||
          (Array.isArray(doc.messages) && doc.messages) ||
          (Array.isArray(doc.history) && doc.history) ||
          (Array.isArray(doc.transcript) && doc.transcript) ||
          (Array.isArray(doc.steps) && doc.steps) ||
          (Array.isArray(doc.events) && doc.events) ||
          (Array.isArray(doc.requests) && doc.requests) ||
          null;
        if (turnArr) {
          for (let i = 0; i < turnArr.length; i++) {
            const turnItem = turnArr[i];
            const hasTurnOwnId = Boolean(
              turnItem &&
                typeof turnItem === 'object' &&
                pickNullishValue(turnItem, [
                  'requestId',
                  'request_id',
                  'reqId',
                  'messageId',
                  'message_id',
                  'id',
                  'uuid'
                ]) !== undefined
            );
            pushTurnCandidate(turnItem, hasTurnOwnId);
          }
        } else {
          pushTurnCandidate(doc, true);
        }
      }
    } catch (_) {
      parsedFullJson = false;
    }
  }

  if (!parsedFullJson) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || (line[0] !== '{' && line[0] !== '[')) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch (_) {
        continue;
      }
      if (Array.isArray(obj)) {
        for (let j = 0; j < obj.length; j++) pushTurnCandidate(obj[j], true);
      } else if (obj && typeof obj === 'object') {
        if (!docProject && (obj.cwd || obj.workspacePath)) {
          docProject = String(obj.cwd || obj.workspacePath).trim();
        }
        if (!docDefaultModel && (obj.type === 'session_meta' || obj.type === 'init') && obj.model) {
          docDefaultModel = unwrapModelString(obj.model);
        }
        const nestedArr =
          (Array.isArray(obj.turns) && obj.turns) ||
          (Array.isArray(obj.messages) && obj.messages) ||
          null;
        if (nestedArr) {
          for (let j = 0; j < nestedArr.length; j++) pushTurnCandidate(nestedArr[j], true);
        } else {
          pushTurnCandidate(obj, true);
        }
      }
    }
  }

  const byReqId = new Map();
  const anonList = [];
  for (let i = 0; i < turnRecords.length; i++) {
    const ev = turnRecords[i];
    if (!ev.requestId) {
      anonList.push(ev);
      continue;
    }
    const prev = byReqId.get(ev.requestId);
    const prevTot = prev
      ? prev.inputTokens + prev.outputTokens + prev.cacheReadTokens + prev.cacheWriteTokens
      : -1;
    const curTot = ev.inputTokens + ev.outputTokens + ev.cacheReadTokens + ev.cacheWriteTokens;
    if (!prev || curTot >= prevTot) {
      byReqId.set(ev.requestId, ev);
    }
  }
  return Array.from(byReqId.values()).concat(anonList);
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

async function collectAllTelemetryAsync(options = {}, nowMsOverride, extraOpts) {
  const baseOpts = options && typeof options === 'object' ? options : {};
  const mergedOpts =
    extraOpts && typeof extraOpts === 'object'
      ? Object.assign({}, baseOpts, extraOpts)
      : baseOpts;
  const homeDir = mergedOpts.homeDir || os.homedir();
  const appData = mergedOpts.appData || getAppDataRoot();
  const nowMs =
    typeof nowMsOverride === 'number' && Number.isFinite(nowMsOverride)
      ? nowMsOverride
      : mergedOpts.nowMs || Date.now();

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

  // 5. GitHub Copilot & Tencent WorkBuddy / CodeBuddy
  const copilotFiles = (
    await collectFlatFilesAsync(path.join(appData, 'Code', 'User', 'globalStorage', 'emptyWindowChatSessions'), isJsonOrJsonl, nowMs)
  )
    .concat(await collectDirectSubfolderFilesAsync(path.join(appData, 'Code', 'User', 'workspaceStorage'), 'chatSessions', isJsonOrJsonl, nowMs))
    .concat(await collectDirectSubfolderFilesAsync(path.join(appData, 'Code - Insiders', 'User', 'workspaceStorage'), 'chatSessions', isJsonOrJsonl, nowMs));
  for (const f of copilotFiles) {
    try {
      const evs = parseCopilotChatJsonl(await readCappedUtf8Async(f), f.path, f.mtimeMs);
      for (let j = 0; j < evs.length; j++) {
        const ev = evs[j];
        byAgent.copilot.push(ev.sourceIde ? ev : Object.assign({}, ev, { sourceIde: 'copilot' }));
      }
    } catch (_) {}
  }

  const realOsHome = os.homedir();
  const hasCustomHome =
    Boolean(mergedOpts.homeDir) &&
    path.resolve(String(mergedOpts.homeDir)) !== path.resolve(realOsHome);
  const workbuddyHome =
    mergedOpts.workbuddyHome || process.env.WORKBUDDY_HOME || path.join(homeDir, '.workbuddy');

  let defaultWbVscodeLogDir;
  if (process.platform === 'win32') {
    const defaultOsLocalAppData = path.join(realOsHome, 'AppData', 'Local');
    const envLocalAppData =
      hasCustomHome &&
      process.env.LOCALAPPDATA &&
      path.resolve(process.env.LOCALAPPDATA) === path.resolve(defaultOsLocalAppData)
        ? ''
        : process.env.LOCALAPPDATA || '';
    defaultWbVscodeLogDir = path.join(
      envLocalAppData || path.join(homeDir, 'AppData', 'Local'),
      'CodeBuddyExtension',
      'Logs',
      'VSCode'
    );
  } else if (process.platform === 'darwin') {
    defaultWbVscodeLogDir = path.join(
      homeDir,
      'Library',
      'Application Support',
      'CodeBuddyExtension',
      'Logs',
      'VSCode'
    );
  } else {
    defaultWbVscodeLogDir = path.join(
      homeDir,
      '.config',
      'CodeBuddyExtension',
      'Logs',
      'VSCode'
    );
  }
  const workbuddyVscodeLogDir = mergedOpts.workbuddyVscodeLogDir || defaultWbVscodeLogDir;

  const wbTraceFiles = (
    await collectRecentFilesRecursiveAsync(path.join(workbuddyHome, 'traces'), isJsonOrJsonl, 3, nowMs)
  ).concat(
    await collectRecentFilesRecursiveAsync(path.join(workbuddyHome, 'projects'), isJsonOrJsonl, 3, nowMs)
  );
  const seenWbRealPaths = new Set();
  const seenWbTraceKeys = new Set();
  const wbTraceRequestIds = new Set();
  for (const wf of wbTraceFiles) {
    let realKey = wf.path;
    try { realKey = await fsp.realpath(wf.path); } catch (_) {}
    if (seenWbRealPaths.has(realKey)) continue;
    seenWbRealPaths.add(realKey);
    try {
      const evs = parseWorkbuddyTraceJsonl(await readCappedUtf8Async(wf), wf.path, wf.mtimeMs);
      for (let j = 0; j < evs.length; j++) {
        const ev = evs[j];
        const tot = (ev.inputTokens || 0) + (ev.outputTokens || 0) + (ev.cacheReadTokens || 0);
        const dKey = `${ev.requestId || ''}|${ev.ts}|${ev.model}|${tot}`;
        if (seenWbTraceKeys.has(dKey)) continue;
        seenWbTraceKeys.add(dKey);
        if (ev.requestId) wbTraceRequestIds.add(ev.requestId);
        byAgent.copilot.push(ev);
      }
    } catch (_) {}
  }

  const wbLogFiles = (
    await collectRecentFilesRecursiveAsync(workbuddyVscodeLogDir, (n) => /\.log$/i.test(n), 2, nowMs)
  ).sort((a, b) => a.mtimeMs - b.mtimeMs);
  const wbLogByReqId = new Map();
  const wbAnonLogs = [];
  for (const lf of wbLogFiles) {
    let realKey = lf.path;
    try { realKey = await fsp.realpath(lf.path); } catch (_) {}
    if (seenWbRealPaths.has(realKey)) continue;
    seenWbRealPaths.add(realKey);
    try {
      const evs = parseWorkbuddyVscodeLog(await readCappedUtf8Async(lf), lf.path, lf.mtimeMs);
      for (let j = 0; j < evs.length; j++) {
        const ev = evs[j];
        if (ev.requestId) {
          if (wbTraceRequestIds.has(ev.requestId)) continue;
          if (wbLogByReqId.has(ev.requestId)) wbLogByReqId.delete(ev.requestId);
          wbLogByReqId.set(ev.requestId, ev);
        } else {
          wbAnonLogs.push(ev);
        }
      }
    } catch (_) {}
  }
  for (const ev of wbLogByReqId.values()) byAgent.copilot.push(ev);
  for (let j = 0; j < wbAnonLogs.length; j++) byAgent.copilot.push(wbAnonLogs[j]);

  // Strictly Read-Only scan of Alibaba Qoder CLI (~/.qoder/projects & ~/.qoder/sessions, 0 credential reads)
  const qoderHome =
    mergedOpts.qoderHome ||
    (hasCustomHome ? path.join(homeDir, '.qoder') : process.env.QODER_HOME || path.join(homeDir, '.qoder'));
  const qoderFiles = (
    await collectQoderSessionFilesAsync(path.join(qoderHome, 'projects'), 3, nowMs)
  ).concat(
    await collectQoderSessionFilesAsync(path.join(qoderHome, 'sessions'), 3, nowMs)
  );
  const seenQoderRealPaths = new Set();
  const qoderByReqId = new Map();
  const qoderAnonEvents = [];
  for (const qf of qoderFiles) {
    if (isQoderCredentialPath(qf.path)) continue;
    let realKey = qf.path;
    try { realKey = await fsp.realpath(qf.path); } catch (_) {}
    if (seenQoderRealPaths.has(realKey)) continue;
    seenQoderRealPaths.add(realKey);
    try {
      const evs = parseQoderSessionFile(await readCappedUtf8Async(qf), qf.path, qf.mtimeMs);
      for (let j = 0; j < evs.length; j++) {
        const ev = evs[j];
        if (ev.requestId) {
          const prev = qoderByReqId.get(ev.requestId);
          const prevTot = prev
            ? (prev.inputTokens || 0) + (prev.outputTokens || 0) + (prev.cacheReadTokens || 0) + (prev.cacheWriteTokens || 0)
            : -1;
          const curTot =
            (ev.inputTokens || 0) + (ev.outputTokens || 0) + (ev.cacheReadTokens || 0) + (ev.cacheWriteTokens || 0);
          if (!prev || curTot >= prevTot) {
            qoderByReqId.set(ev.requestId, ev);
          }
        } else {
          qoderAnonEvents.push(ev);
        }
      }
    } catch (_) {}
  }
  for (const ev of qoderByReqId.values()) byAgent.copilot.push(ev);
  for (let j = 0; j < qoderAnonEvents.length; j++) byAgent.copilot.push(qoderAnonEvents[j]);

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
  if (/doubao.*code/i.test(m)) return 'Doubao Code';
  if (/doubao.*thinking/i.test(m)) return 'Doubao Thinking';
  if (/doubao/i.test(m)) return 'Doubao';
  if (/hunyuan.*(?:t1|pro|reasoner)/i.test(m)) return 'Hunyuan T1';
  if (/hunyuan/i.test(m)) return 'Hunyuan TurboS';
  if (/qwen.*coder|qoder/i.test(m)) return 'Qwen Coder';
  if (/qwen/i.test(m)) return 'Qwen';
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
  if (/deepseek-reasoner|deepseek-r1/i.test(m)) return 'DeepSeek R1';
  if (/deepseek/i.test(m)) return 'DeepSeek';
  if (/kimi|moonshot/i.test(m)) return 'Kimi';
  if (/glm/i.test(m)) return 'GLM';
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

function computeWindowBurnRate(args, nowMs = Date.now()) {
  if (!args || typeof args !== 'object') return null;
  const {
    quotaType,
    billingMode,
    windowStart,
    resetsInMs,
    remainingPct,
    isCoolingDown,
    hasOfficialAgyQuota,
    agyActiveWindowKind
  } = args;

  if (billingMode !== 'subscription') return null;
  if (remainingPct === null || remainingPct === undefined || !Number.isFinite(Number(remainingPct))) {
    return null;
  }
  if (isCoolingDown) return null;
  const remPct = Number(remainingPct);
  if (remPct <= 0 || remPct >= 100) return null;
  if (quotaType !== '5h') return null;
  if (hasOfficialAgyQuota && agyActiveWindowKind === 'weekly') return null;

  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const safeResetsIn = Number(resetsInMs) || 0;
  let elapsedMs = 0;
  if (windowStart && Number.isFinite(Number(windowStart)) && safeNow > Number(windowStart)) {
    elapsedMs = Math.min(FIVE_HOURS_MS, safeNow - Number(windowStart));
  } else if (safeResetsIn > 0 && safeResetsIn < FIVE_HOURS_MS) {
    elapsedMs = FIVE_HOURS_MS - safeResetsIn;
  }

  const usedPct = 100 - remPct;
  if (elapsedMs < 10 * 60 * 1000 || usedPct < 5) return null;

  const burnPctPerHour = Math.round((usedPct / (elapsedMs / 3600000)) * 10) / 10;
  const etaZeroMs = burnPctPerHour > 0 ? Math.round((remPct / burnPctPerHour) * 3600000) : null;
  const willExhaustBeforeReset = Boolean(
    etaZeroMs !== null && safeResetsIn > 0 && etaZeroMs < safeResetsIn
  );

  return {
    burnPctPerHour,
    etaZeroMs,
    willExhaustBeforeReset
  };
}

function formatLocalUtcOffsetTag(tsOrDate) {
  let rawTzOffset;
  if (tsOrDate && typeof tsOrDate.getTimezoneOffset === 'function') {
    rawTzOffset = tsOrDate.getTimezoneOffset();
  } else {
    const d = tsOrDate !== undefined && tsOrDate !== null ? new Date(tsOrDate) : new Date();
    rawTzOffset = Number.isNaN(d.getTime()) ? 0 : d.getTimezoneOffset();
  }
  const offsetMin = -Math.round(Number(rawTzOffset) || 0);
  if (offsetMin === 0) return 'UTC';
  const sign = offsetMin > 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const hours = Math.floor(absMin / 60);
  const mins = absMin % 60;
  return mins > 0
    ? `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`
    : `UTC${sign}${hours}`;
}

function computeAgentSummary(agentDef, rawEvents, planCfg, calCfg, nowMs = Date.now(), opts) {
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
  let hasOfficialAgyQuota = false;
  let agyActivePool = null;
  let agyActiveWindowKind = null;
  let agyQuotaBuckets = null;

  const rawAgyQuota = opts && opts.agyQuota && opts.agyQuota.ok ? opts.agyQuota : null;
  if (agentDef.id === 'gemini' && billingMode === 'subscription' && rawAgyQuota) {
    const bGem5h = normalizeAgyBucketForNow(rawAgyQuota.gemini5h, nowMs);
    const bGemWeekly = normalizeAgyBucketForNow(rawAgyQuota.geminiWeekly, nowMs);
    const b3p5h = normalizeAgyBucketForNow(rawAgyQuota.thirdParty5h, nowMs);
    const b3pWeekly = normalizeAgyBucketForNow(rawAgyQuota.thirdPartyWeekly, nowMs);

    if (bGem5h || bGemWeekly || b3p5h || b3pWeekly) {
      const lastEv = sorted.length > 0 ? sorted[sorted.length - 1] : null;
      const isRecentEv = Boolean(lastEv && nowMs - lastEv.ts <= ACTIVE_RECENT_MS);
      const evBucket =
        lastEv && typeof lastEv.quotaBucket === 'string' ? lastEv.quotaBucket.trim().toLowerCase() : '';
      let recentThirdParty = false;
      if (isRecentEv) {
        if (evBucket === '3p' || /3p|third|claude|gpt/i.test(evBucket)) {
          recentThirdParty = Boolean(b3p5h || b3pWeekly);
        } else if (evBucket === 'gemini' || /gemini/i.test(evBucket)) {
          recentThirdParty = false;
        } else {
          recentThirdParty =
            /claude|opus|sonnet|haiku|gpt/i.test(String((lastEv && lastEv.model) || '')) &&
            Boolean(b3p5h || b3pWeekly);
        }
      }
      const activePool = recentThirdParty
        ? '3p'
        : bGem5h || bGemWeekly
        ? 'gemini'
        : '3p';

      const p5h = activePool === '3p' ? b3p5h : bGem5h;
      const pWeekly = activePool === '3p' ? b3pWeekly : bGemWeekly;
      const exhausted5h = p5h && p5h.remainingPct === 0 && p5h.resetsInMs > 0 ? p5h : null;
      const exhaustedWeekly =
        pWeekly && pWeekly.remainingPct === 0 && pWeekly.resetsInMs > 0 ? pWeekly : null;

      let primary = null;
      if (exhausted5h && exhaustedWeekly) {
        primary = exhaustedWeekly.resetsInMs >= exhausted5h.resetsInMs ? exhaustedWeekly : exhausted5h;
      } else if (exhausted5h || exhaustedWeekly) {
        primary = exhausted5h || exhaustedWeekly;
      } else if (
        pWeekly &&
        pWeekly.remainingPct < 20 &&
        (!p5h || pWeekly.remainingPct < p5h.remainingPct)
      ) {
        primary = pWeekly;
      } else {
        primary = p5h || pWeekly;
      }

      if (primary) {
        remainingPct = primary.remainingPct;
        effectiveResetAt = primary.resetAt;
        effectiveResetsInMs = primary.resetsInMs;
        isCoolingDown = remainingPct === 0 && effectiveResetsInMs > 0;
        hasOfficialAgyQuota = true;
        agyActivePool = activePool;
        agyActiveWindowKind = primary.window;
        agyQuotaBuckets = {
          activePool,
          activeWindowKind: primary.window,
          gemini5h: bGem5h,
          geminiWeekly: bGemWeekly,
          thirdParty5h: b3p5h,
          thirdPartyWeekly: b3pWeekly
        };
      }
    }
  }

  if (billingMode === 'subscription' && !hasOfficialAgyQuota) {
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
  }

  let statusLevel = 'green';
  if (isCoolingDown || (remainingPct !== null && remainingPct <= 12)) {
    statusLevel = 'red';
  } else if (remainingPct !== null && remainingPct < 20) {
    statusLevel = 'yellow';
  }

  const hasLogs = sorted.length > 0;
  const lastEventTs = hasLogs ? sorted[sorted.length - 1].ts : 0;
  const isCalibrated =
    hasOfficialAgyQuota ||
    (billingMode === 'subscription' &&
      (learnedCeilingUsd !== null ||
        Boolean(cal.blockedUntilTs && nowMs < cal.blockedUntilTs) ||
        Boolean(cal.manualSync && cal.manualSync.expiresAtTs && nowMs < cal.manualSync.expiresAtTs)));
  const isDetected = hasLogs || isCalibrated || hasOfficialAgyQuota;

  const roiMultiple = isDetected && billingMode === 'subscription' && monthlyPrice > 0
    ? stats30d.usd / monthlyPrice
    : null;
  const topModels = computeTopModels(win.events, billingMode);

  const hostAppName = String((opts && opts.appName) || '').toLowerCase();
  const isHostWorkbuddy = hostAppName.includes('codebuddy') || hostAppName.includes('workbuddy');
  let displayName = agentDef.name;
  let displayLabel = agentDef.label || agentDef.name;
  let displayShort = agentDef.short;
  let hasCopilotSource = false;
  let hasWorkbuddySource = false;
  let hasQoderSource = false;

  if (agentDef.id === 'copilot') {
    hasWorkbuddySource = sorted.some((e) => e && e.sourceIde === 'workbuddy');
    hasQoderSource = sorted.some((e) => e && e.sourceIde === 'qoder');
    hasCopilotSource = sorted.some((e) => e && (e.sourceIde || 'copilot') === 'copilot');
    const onlyWorkbuddyExtInstalled = Boolean(opts && opts.onlyWorkbuddyExtInstalled);
    const hasWbPresence = Boolean(
      hasWorkbuddySource || isHostWorkbuddy || onlyWorkbuddyExtInstalled
    );
    if (hasQoderSource) {
      if (hasCopilotSource) {
        displayName = 'GitHub Copilot / Qoder';
        displayLabel = 'Copilot/Qoder';
        displayShort = 'Copilot/Qoder';
      } else if (hasWbPresence) {
        displayName = 'WorkBuddy / Qoder';
        displayLabel = 'WB/Qoder';
        displayShort = 'WB/Qoder';
      } else {
        displayName = 'Qoder CLI';
        displayLabel = 'Qoder';
        displayShort = 'Qoder';
      }
    } else if (hasCopilotSource && (hasWorkbuddySource || isHostWorkbuddy)) {
      displayName = 'GitHub Copilot / WorkBuddy';
      displayLabel = 'Copilot / WorkBuddy';
      displayShort = 'Copilot/WB';
    } else if (!hasCopilotSource && hasWbPresence) {
      displayName = 'WorkBuddy / CodeBuddy';
      displayLabel = 'WorkBuddy';
      displayShort = 'WorkBuddy';
    }
  }

  const windowActive = hasOfficialAgyQuota
    ? Boolean(effectiveResetsInMs > 0 || win.active || isCoolingDown)
    : win.active || Boolean(billingMode === 'subscription' && cal.blockedUntilTs && nowMs < cal.blockedUntilTs);
  const burnWindowStart =
    hasOfficialAgyQuota && effectiveResetAt
      ? effectiveResetAt - FIVE_HOURS_MS
      : win.windowStart;
  const burnRate = computeWindowBurnRate(
    {
      quotaType,
      billingMode,
      windowActive,
      windowStart: burnWindowStart,
      resetAt: effectiveResetAt,
      resetsInMs: effectiveResetsInMs,
      remainingPct,
      isCoolingDown,
      hasOfficialAgyQuota,
      agyActiveWindowKind
    },
    nowMs
  );

  return {
    id: agentDef.id,
    name: displayName,
    label: displayLabel,
    short: displayShort,
    quotaType,
    hasLogs,
    isCalibrated,
    hasOfficialAgyQuota,
    agyActivePool,
    agyActiveWindowKind,
    agyQuotaBuckets,
    isDetected,
    lastEventTs,
    billingMode,
    monthlyPrice,
    roiMultiple,
    windowActive,
    windowStart: win.windowStart,
    resetAt: effectiveResetAt,
    resetsInMs: effectiveResetsInMs,
    isCoolingDown,
    statusLevel,
    learnedCeilingUsd,
    learnedCeilingBurnUsd: hasExplicitBurnCeiling ? Number(cal.learnedCeilingBurnUsd) : null,
    sharedPoolNote: (agentDef.id === 'codex' && billingMode === 'subscription')
      ? 'Shared ChatGPT + Codex subscription quota pool'
      : '',
    remainingPct,
    burnRate,
    statsWindow,
    statsToday,
    stats7d,
    stats30d,
    topModels,
    hasCopilotSource,
    hasWorkbuddySource,
    hasQoderSource,
    isHostWorkbuddy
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

async function resolveSnapshotAgyQuotaAsync(options, homeDir, nowMs) {
  if (options && options.agyQuota !== undefined) {
    return options.agyQuota;
  }
  if (options && options.skipAgyCli) {
    return null;
  }
  if (options && typeof options.agyRunner === 'function') {
    return collectAgyCliQuotaAsync({
      homeDir,
      nowMs,
      forceRefresh: Boolean(options.forceAgy),
      runner: options.agyRunner
    });
  }

  const isCustomHome = Boolean(options && options.homeDir && options.homeDir !== os.homedir());
  if (isCustomHome) {
    const customBin = await findExistingAgyBinaryAsync(homeDir);
    if (!customBin) return null;
    return collectAgyCliQuotaAsync({
      homeDir,
      nowMs,
      forceRefresh: Boolean(options.forceAgy)
    });
  }

  const diskSnap = await readDiskAgyCacheAsync();
  if (diskSnap && typeof diskSnap === 'object' && !options.forceAgy) {
    const ageMs = nowMs - (Number(diskSnap.fetchedAt) || 0);
    const ttl = diskSnap.ok ? AGY_USAGE_TTL_MS : AGY_NEGATIVE_TTL_MS;
    if (ageMs >= 0 && ageMs < ttl) {
      return diskSnap.ok && isPersistedAgyQuotaUsable(diskSnap, nowMs) ? diskSnap : null;
    }
    if (diskSnap.ok && isPersistedAgyQuotaUsable(diskSnap, nowMs)) {
      if (!agyBgRefreshInFlight) {
        agyBgRefreshInFlight = true;
        collectAgyCliQuotaAsync({ homeDir, forceRefresh: true, unrefChild: true })
          .then((fresh) => {
            if (fresh) return writeDiskAgyCacheAsync(fresh);
          })
          .catch(() => {})
          .finally(() => {
            agyBgRefreshInFlight = false;
          });
      }
      return diskSnap;
    }
  }

  const binOnDisk = await findExistingAgyBinaryAsync(homeDir);
  if (!binOnDisk && !options.forceAgy) {
    return null;
  }
  const fresh = await collectAgyCliQuotaAsync({
    homeDir,
    nowMs,
    forceRefresh: Boolean(options.forceAgy)
  });
  await writeDiskAgyCacheAsync(fresh);
  return fresh && fresh.ok ? fresh : null;
}

async function getFullSnapshotAsync(options = {}) {
  const nowMs = options.nowMs || Date.now();
  const homeDir = options.homeDir || os.homedir();
  const state = loadLocalState();
  const plans = state.plans || {};
  const cals = state.calibrations || {};
  const [rawByAgent, agyQuota] = await Promise.all([
    collectAllTelemetryAsync({
      nowMs,
      homeDir,
      appData: options.appData
    }),
    resolveSnapshotAgyQuotaAsync(options, homeDir, nowMs)
  ]);

  const summaries = AGENT_DEFS.map((def) =>
    computeAgentSummary(
      def,
      rawByAgent[def.id] || [],
      plans[def.id],
      cals[def.id],
      nowMs,
      def.id === 'gemini' && agyQuota ? { agyQuota } : undefined
    )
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
    agyQuota: agyQuota || null,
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
  EXTENSION_VERSION,
  AGENT_DEFS,
  FIVE_HOURS_MS,
  ACTIVE_RECENT_MS,
  AGY_USAGE_TTL_MS,
  AGY_NEGATIVE_TTL_MS,
  parseAgyUsageJsonOutput,
  resolveAgyCliCandidates,
  findExistingAgyBinaryAsync,
  collectAgyCliQuotaAsync,
  clearAgyCliQuotaCache,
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
  parseWorkbuddyTimestamp,
  parseWorkbuddyTraceJsonl,
  parseWorkbuddyVscodeLog,
  isQoderCredentialPath,
  parseQoderSessionFile,
  parseKiroSessionFile,
  prettifyModelName,
  formatModelDisplayName: prettifyModelName,
  computeTopModels,
  computeWindowBurnRate,
  formatLocalUtcOffsetTag,
  computeAgentSummary,
  selectActiveAgent,
  pickBestAvailableAgent,
  collectAllTelemetryAsync,
  collectAllAgentEventsAsync: collectAllTelemetryAsync,
  getFullSnapshotAsync,
  computeProjectBreakdown,
  formatDuration,
  formatUsd,
  formatTokens
};
