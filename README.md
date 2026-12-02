# AI Usage, Cost & Quota

![5 AI Agents](https://img.shields.io/badge/5_AI_Agents-One_Shelf-38bdf8?style=flat-square&labelColor=141926)
![100% Local](https://img.shields.io/badge/100%25_Local-Zero_Ban_Risk-34d399?style=flat-square&labelColor=141926)
![Zero Setup](https://img.shields.io/badge/Zero_Setup-0%25_Idle_CPU-60a5fa?style=flat-square&labelColor=141926)
[![By PrySky Labs](https://img.shields.io/badge/By-PrySky_Labs-a78bfa?style=flat-square&labelColor=141926)](https://prysky.com)
![License MIT](https://img.shields.io/badge/License-MIT-94a3b8?style=flat-square&labelColor=141926)

Track your **5-hour session windows**, **usage limits**, **AI credits**, and **dollar value** across **Claude Code**, **OpenAI Codex**, **Google Gemini / Antigravity**, **Cursor**, and **GitHub Copilot** side by side on a single local dashboard. Works out of the box by reading standard local session records on your computer—with zero background network requests and zero access to your account login keys.

![AI Usage, Cost & Quota Demo](https://raw.githubusercontent.com/PrySky-Labs/token-limits-monitor/main/assets/token-limits-monitor-demo.gif)

---

## ⚡ 15-Second Quick Start

1. **Glance at the bottom-right Status Bar** to see your active agent and exact **5-hour window reset countdown** without digging through deep settings screens.
2. **Click the Status Bar indicator** (`AI Ready` / `Cld · resets in 1h 42m`) to open the **Multi-Agent Comparison Shelf** and check the green top banner showing which backup agent has a fresh window right now.
3. **Select your plan once per card** (`⚙ Plan / Billing` → flat `$20 / $100 / $200` subscription or `Paid API`), and click **`⚡ Hit Limit Now`** once if an agent ever rate-limits you—the extension learns your real 5-hour ceiling automatically.

---

## When You Need This

| Your Situation | What You Get |
| :--- | :--- |
| **Mid-task 5-hour lockout:** Your primary coding agent suddenly pauses your session for hours in the middle of a sprint. | Exact **5h Reset countdown** (`Resets in 1h 18m at 19:40`) plus a live top banner pointing to your freshest available backup agent. |
| **Paying for 3–4 AI plans (\$60–\$200/mo):** You keep several subscriptions active without knowing which ones truly carry your daily work. | Side-by-side **API Value & ROI** on every subscription card (`Plan $20/mo · API Value $78.40 · 3.9× ROI`) vs. real **Spent \$** on metered API keys. |
| **Concerned about extensions risking your account:** Tools that probe internal ports, read browser cookies, or send automated wake-up prompts can trigger account flags. | **100% passive local reading.** Zero credential access, zero system keychain prompts, and zero background pings. |
| **Tired of misleading "40% left" right before a block:** Uncalibrated progress bars guess blindly when model weights shift. | **Honest 1-click calibration:** displays factual reset timers and session volume out of the box, then tracks `% remaining` once calibrated to your real limit via **`⚡ Hit Limit Now`** or **`🎚 Sync %`**. |

---

## Key Features

- **5 Leading AI Ecosystems on One Shelf:**
  - **Claude Code** — tracks session activity, prompt cache efficiency, and exact 5-hour window reset times from standard local session records.
  - **Google Gemini / Antigravity** — tracks local `Antigravity` and `Gemini CLI` sessions with full input, cached context, and reasoning breakdowns.
  - **OpenAI Codex** — tracks local `Codex` sessions, cached tokens, and reasoning load with zero network overhead.
  - **Cursor** — estimates usage automatically from local agent sessions out of the box, paired with optional 1-click **`Sync usage.csv`** for cent-exact billing reconciliation.
  - **GitHub Copilot** — tracks local `Chat & Agent` turns, token volume, and metered `AI Credits`.
- **Clear Separation of Flat Subscriptions vs. Metered Spend:**
  - **Subscription Mode (default):** never displays alarming dollar charges in your Status Bar; frames usage on the shelf as **included plan value & ROI** (`Plan $20/mo (Included)`).
  - **Paid API / Overages Mode:** displays direct daily and 7-day dollar spend (`Spent Today: $1.85`).
- **3 Status Bar Styles (`tokenLimitsMonitor.statusBarMode`):**
  - `leader` *(default)* — active agent + 5h reset timer or calibrated `% remaining`;
  - `trafficLight` — compact status row across your active agents (`🟢 Gem · 🟡 Cld 1h 42m · 🟢 Cdx`);
  - `minimal` — compact indicator for smaller laptop screens.

---

## What This Extension Does Not Do (By Design)

- **Does not read login keys, browser cookies, or system password stores:** your account credentials remain completely untouched.
- **Does not send background "wake-up" prompts:** zero automated requests are ever sent to any AI provider, so it never consumes a single token of your quota.
- **Does not invent uncalibrated quota percentages:** until you click **`⚡ Hit Limit Now`** at a real rate-limit (or enter your current `%` via **`🎚 Sync %`**), cards display factual reset timers and actual session load rather than guessed percentages.
- **Inline single-line completions:** for GitHub Copilot and Cursor, local records cover **Chat & Agent** sessions; inline Tab ghost-text completions are not logged to local session files by the editor.

---

## Commands

- `Open AI Usage & Quota Shelf` (`tokenLimitsMonitor.openShelf`)
- `Quick Actions & Limit Calibration` (`tokenLimitsMonitor.quickMenu`)
- `Hit Limit Now (Learn My 5h Quota Ceiling)` (`tokenLimitsMonitor.hitLimitNow`)
- `Sync Cursor usage.csv (Exact Match)` (`tokenLimitsMonitor.importCursorCsv`)
- `Refresh Local AI Telemetry` (`tokenLimitsMonitor.refresh`)

---

*Built by **[PrySky Labs](https://prysky.com)**. Independent developer utility; not affiliated with or endorsed by Anthropic, OpenAI, Google, Anysphere, or GitHub.*
