**Usage Quota** — see what is left on your AI coding plans, and when your 5-hour session window resets.

![All AI Plans](https://img.shields.io/badge/All_AI_Plans-One_Shelf-38bdf8?style=flat-square&labelColor=141926)
![100% Local](https://img.shields.io/badge/100%25_Local-Zero_Ban_Risk-34d399?style=flat-square&labelColor=141926)
![Zero Dependencies](https://img.shields.io/badge/Zero_Dependencies-MCP_%2B_CLI-60a5fa?style=flat-square&labelColor=141926)
[![By PrySky Labs](https://img.shields.io/badge/By-PrySky_Labs-a78bfa?style=flat-square&labelColor=141926)](https://prysky.com/extensions/ai-usage-cost-quota/)
![License MIT](https://img.shields.io/badge/License-MIT-94a3b8?style=flat-square&labelColor=141926)

Track your **5-hour session windows**, **monthly model quotas**, **AI credits**, **subscription ROI**, and **per-project dollar spend** from standard local session records—with zero background network calls, zero credential access, and zero risk to your accounts. Built as a **zero-dependency MCP Server + Agent Skill + CLI** for **Google Antigravity 2.0**, **Cursor (Grok Build)**, **Claude Code**, **GitHub Copilot CLI**, and **Google Gemini CLI**.

![Usage Quota Demo](https://raw.githubusercontent.com/PrySky-Labs/token-limits-monitor/main/assets/quota-core-demo-v2.gif)

*[Step-by-step guide, live screens & full product overview at **prysky.com/extensions/ai-usage-cost-quota/**](https://prysky.com/extensions/ai-usage-cost-quota/)*

---

## ⚡ Quick Install (Agent CLI & MCP)

### 1. Google Antigravity 2.0 (`agy`)
```bash
agy plugin install https://github.com/PrySky-Labs/token-limits-monitor
```

### 2. Claude Code (`/plugin`)
```text
/plugin install PrySky-Labs/token-limits-monitor
```
*(For Claude Code versions older than `v2.1.337`: first run `/plugin marketplace add PrySky-Labs/token-limits-monitor`, then `/plugin install token-limits-monitor@prysky-labs`.)*

### 3. GitHub Copilot CLI
```bash
copilot plugin marketplace add PrySky-Labs/token-limits-monitor
```
*(Then install `Usage Quota` via `/plugin install` inside `copilot`.)*

### 4. Google Gemini CLI
```bash
gemini extensions install https://github.com/PrySky-Labs/token-limits-monitor
```

### 5. Cursor / Grok Build / Any MCP Client (`mcp.json`)
```json
{
  "mcpServers": {
    "token-limits-monitor": {
      "command": "npx",
      "args": ["-y", "github:PrySky-Labs/token-limits-monitor", "mcp"]
    }
  }
}
```
*(Or point `"args"` directly to a cloned `mcp/server.js` with `node`.)*

---

## What You Can Ask Directly in Chat (MCP Tools + Skill)

Once installed, ask your agent naturally in chat:
- *"How much time is left on my 5-hour windows and what is my subscription ROI?"* → `ai_quota_status`
- *"Which AI coding agent has the freshest window for my next heavy refactor?"* → `ai_quota_best_agent`
- *"Break down my AI dollar value and token usage per project over the last 30 days."* → `ai_quota_project_costs`
- *"Claude just hit its 5-hour limit—record my ceiling now."* → `ai_quota_calibrate`

Or run the local terminal CLI directly:
```bash
node bin/ai-quota.js status
node bin/ai-quota.js best
node bin/ai-quota.js projects 30
```

---

## When Developers Need an AI Usage, Cost & Quota Monitor

| Developer Situation | What Usage Quota Delivers |
| :--- | :--- |
| **Mid-task 5-hour session lockout:** Your primary coding agent pauses your session for hours in the middle of a feature. | Exact **5h Reset countdown** plus an instant recommendation of your freshest installed backup agent (`Working Now` + `Backup Ready`). |
| **Paying $60–$200/month across 3–4 AI coding plans:** You keep multiple subscriptions active without knowing which ones carry your daily work. | Side-by-side **30-day API Value & ROI** (`Plan $20/mo · 5.9× ROI`) separated cleanly from metered **Paid API Spend** (`Spent Today: $1.85`). |
| **Billing client repositories or auditing project costs:** You need to see where your monthly AI budget actually went. | Instant **per-project dollar & token breakdown** across all local coding agents over `1`, `7`, or `30` days. |
| **Concerned about tools risking your account:** Utilities that probe internal ports, read browser cookies, or send automated wake-up prompts can trigger bans. | **100% passive local reading.** Zero credential access, zero keychain prompts, and zero background pings. |

---

## Why Usage Quota Beats Manual Dashboards & Proxy Trackers

| Capability | Usage Quota (1-Click Local MCP + CLI) | Manual Web Billing & CLI Checks | Port-Probing & Auto-Ping Trackers | Third-Party API Proxy Wrappers |
| :--- | :--- | :--- | :--- | :--- |
| **Setup & Account Login** | **Zero setup** — works immediately with no keys or sign-in | Must open 4–5 separate browser billing pages manually | Often reads local auth tokens, cookies, or internal process ports | Requires replacing base API URLs and routing traffic through a proxy |
| **Account Ban & Security Risk** | **Zero risk** — 100% passive read-only local file inspection | Safe, but slow and interrupts coding flow | High risk — automated pings and port scraping can trigger abuse flags | Exposes source code prompts and API credentials to external servers |
| **Extra Quota Consumed** | **0 tokens** — never sends background prompts | 0 tokens | Burns your 5-hour quota whenever scheduled wake-up pings fire | Adds proxy latency and cannot wrap flat-rate subscriptions |
| **All Subscriptions Together** | **Yes** — Claude Code, Codex, Gemini / Antigravity, Cursor / Grok Build & Copilot / WorkBuddy | No — each vendor only shows its own isolated billing page | Usually locked to a single tool or single AI provider | Only tracks raw API keys; blind to flat `$20–$200/mo` subscriptions |

---

## Security & Privacy Boundaries (What Usage Quota Never Does)

- **Never reads login keys, browser cookies, or system password stores:** your account credentials remain untouched.
- **Never sends background "wake-up" prompts or telemetry uploads:** zero outbound requests are ever sent to any AI provider.
- **Never invents uncalibrated quota percentages:** displays factual reset timers and actual session volume out of the box, tracking `% remaining` once calibrated to your real limit via `hit_limit` or `sync_pct`.

---

## Frequently Asked Questions (FAQ)

### How do I check when my Claude Code or OpenAI Codex (including shared ChatGPT + Codex subscription pool awareness) 5-hour usage window resets?
Call `ai_quota_status` in chat (or run `node bin/ai-quota.js status`) to inspect the exact remaining countdown (`resets in 3h 47m`) detected from standard local session timestamps on your workstation. Once the 5-hour rolling window expires without new turns, the agent automatically returns to a fresh ready state.

### Can an AI usage tracker get my Claude, Cursor, or Antigravity account banned?
Account flags happen when utilities hook internal process ports, scrape authentication cookies, or send automated background "wake-up" prompts to provider servers. Usage Quota runs 100% offline in passive read-only mode—making zero network requests and never touching credentials, so account ban risk stays at zero.

### How do I calculate whether my $20–$200/month AI coding subscriptions are worth the cost?
Configure your monthly plan price via `ai_quota_calibrate` (`action: "set_plan"`). Usage Quota prices every input, cached-context, reasoning, and output token at public API model rates to compute your 30-day equivalent API dollar value and ROI multiple across subscriptions actually used on your machine.

### How can I break down AI token usage and dollar cost per project repository?
Call `ai_quota_project_costs` with `days: 1`, `7`, or `30` (or run `node bin/ai-quota.js projects 30`). Usage Quota groups local turns across all detected coding agents by workspace folder so freelancers and engineering teams can audit per-project AI spend in seconds.

---

## Related Local-First Developer Tools by PrySky Labs

- **[Token Saver](https://prysky.com/extensions/token-saver/)** — Trim noisy repository context, inspect token weight before sending prompts, and stretch every 5-hour AI coding window further.
- **[Coding from Phone](https://prysky.com/extensions/agent-remote/)** — Receive end-to-end encrypted lock-screen alerts when long-running coding agents finish or pause for input, and reply by voice or text from your phone.
- **[AI Voice Mic](https://prysky.com/extensions/ai-voice-mic/)** — Dictate detailed engineering prompts directly into your AI coding chat with fast voice input and workspace filename recognition.

*Built by **[PrySky Labs](https://prysky.com/extensions/ai-usage-cost-quota/)**. Independent open-source wrapper (`MIT`); not affiliated with or endorsed by Anthropic, OpenAI, Google, xAI, Anysphere, or GitHub.*
