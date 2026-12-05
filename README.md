**Usage Quota** — see what is left on Claude, Codex, Cursor, Antigravity & Copilot, and when your 5-hour window resets.

![5 AI Agents](https://img.shields.io/badge/5_AI_Agents-One_Shelf-38bdf8?style=flat-square&labelColor=141926)
![100% Local](https://img.shields.io/badge/100%25_Local-Zero_Ban_Risk-34d399?style=flat-square&labelColor=141926)
![Zero Dependencies](https://img.shields.io/badge/Zero_Dependencies-MCP_%2B_IDE-60a5fa?style=flat-square&labelColor=141926)
[![By PrySky Labs](https://img.shields.io/badge/By-PrySky_Labs-a78bfa?style=flat-square&labelColor=141926)](https://prysky.com)
![License MIT](https://img.shields.io/badge/License-MIT-94a3b8?style=flat-square&labelColor=141926)

Track your **5-hour session windows**, **monthly model quotas**, **AI credits**, **subscription ROI**, and **per-project dollar spend** across **Claude Code**, **OpenAI Codex**, **Google Gemini / Antigravity**, **Cursor**, and **GitHub Copilot** in one place. Available both as a **zero-dependency MCP Server + Agent Skill + CLI** (for **Antigravity 2.0**, **Claude Code**, **Cursor**, and **Gemini CLI**) and as a **visual IDE extension** (for **Antigravity IDE**, **Cursor**, **Windsurf**, and **VS Code**)—100% locally with zero background network calls and zero risk to your accounts.

![Usage Quota Demo](https://raw.githubusercontent.com/PrySky-Labs/token-limits-monitor/main/assets/quota-core-demo-v2.gif)

*[Step-by-step screens & full product overview at **prysky.com**](https://prysky.com)*

---

## ⚡ Quick Install (Agent CLI, MCP & IDE)

### 1. Google Antigravity 2.0 (`agy`)
```bash
agy plugin install https://github.com/PrySky-Labs/token-limits-monitor
```

### 2. Claude Code (`/plugin`)
```text
/plugin marketplace add PrySky-Labs/token-limits-monitor
/plugin install token-limits-monitor@prysky-labs
```

### 3. Google Gemini CLI
```bash
gemini extensions install https://github.com/PrySky-Labs/token-limits-monitor
```

### 4. Cursor / Any MCP Client (`mcp.json`)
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

### 5. Visual IDE Shelf & Status Bar (`Antigravity IDE` · `Cursor` · `Windsurf` · `VS Code`)
- **Open VSX (`Antigravity`, `Cursor`, `Windsurf`, `VSCodium`):** [`PRYSKY-Studio.token-limits-monitor`](https://open-vsx.org/extension/PRYSKY-Studio/token-limits-monitor)
- **VS Code Marketplace:** [`PRYSKY-Studio.token-limits-monitor`](https://marketplace.visualstudio.com/items?itemName=PRYSKY-Studio.token-limits-monitor)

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

## When You Need This

| Your Situation | What You Get |
| :--- | :--- |
| **Mid-task 5-hour lockout:** Your primary coding agent pauses your session for hours in the middle of a feature. | Exact **5h Reset countdown** plus an instant recommendation of your freshest installed backup agent. |
| **Paying for 3–4 AI plans (\$60–\$200/mo):** You keep multiple subscriptions active without knowing which ones carry your daily work. | Side-by-side **API Value & ROI** (`Plan $20/mo · 5.9× ROI`) separated cleanly from metered **Paid API Spend** (`Spent Today: $1.85`). |
| **Billing client repositories or auditing project costs:** You need to see where your monthly AI budget actually went. | Instant **per-project dollar & token breakdown** across all local coding agents over `1`, `7`, or `30` days. |
| **Concerned about extensions risking your account:** Tools that probe internal ports, read browser cookies, or send automated wake-up prompts can trigger bans. | **100% passive local reading.** Zero credential access, zero keychain prompts, and zero background pings. |

---

## What It Does Not Do (By Design)

- **Does not read login keys, browser cookies, or system password stores:** your account credentials remain untouched.
- **Does not send background "wake-up" prompts:** zero automated requests are ever sent to any AI provider.
- **Does not invent uncalibrated quota percentages:** displays factual reset timers and actual session volume out of the box, tracking `% remaining` once calibrated to your real limit via `hit_limit` or `sync_pct`.

---

## More Developer Tools by [PrySky Labs](https://prysky.com)

- **[Agent Remote](https://github.com/PrySky-Labs/agent-remote)** — Zero-knowledge E2EE mobile remote control, lock-screen sound alerts & voice replies for AI coding agents via 15s camera QR.

*Built by **[PrySky Labs](https://prysky.com)**. Independent open-source wrapper (`MIT`); not affiliated with or endorsed by Anthropic, OpenAI, Google, Anysphere, or GitHub.*
