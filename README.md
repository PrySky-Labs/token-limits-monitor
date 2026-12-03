# Cursor & Antigravity Quota

![5 AI Agents](https://img.shields.io/badge/5_AI_Agents-One_Shelf-38bdf8?style=flat-square&labelColor=141926)
![100% Local](https://img.shields.io/badge/100%25_Local-Zero_Ban_Risk-34d399?style=flat-square&labelColor=141926)
![Zero Setup](https://img.shields.io/badge/Zero_Setup-0%25_Idle_CPU-60a5fa?style=flat-square&labelColor=141926)
[![By PrySky Labs](https://img.shields.io/badge/By-PrySky_Labs-a78bfa?style=flat-square&labelColor=141926)](https://prysky.com)
![License MIT](https://img.shields.io/badge/License-MIT-94a3b8?style=flat-square&labelColor=141926)

Track your **5-hour session windows**, **monthly model quotas**, **AI credits**, and **subscription ROI** in **Google Antigravity IDE**, **Cursor**, **Windsurf (Devin)**, **Trae**, **Kiro**, and **VSCodium**—with all 5 AI ecosystems (**Gemini / Antigravity**, **Cursor**, **Claude Code**, **OpenAI Codex**, and **GitHub Copilot**) side by side on one shelf. Works 100% locally from standard session records on your computer, with zero background network requests, zero credential access, and zero risk of account bans.

![AI Usage & Quota Demo](https://raw.githubusercontent.com/PrySky-Labs/token-limits-monitor/main/assets/quota-core-demo-v2.gif)

*[Step-by-step screens & full product overview at **prysky.com**](https://prysky.com)*

---

## ⚡ 15-Second Quick Start

1. **Automatic first-launch shelf + Left Gauge Icon:** Right after install, the **AI Usage & Quota** shelf opens once automatically. Anytime later, click the **Gauge icon on the left Activity Bar** or the **bottom-right Status Bar indicator** (`Gem 84% · Cld 1h 42m · Cdx`) to open it in 1 click.
2. **See your freshest agent immediately:** Check the green **`BEST AVAILABLE NOW`** banner at the top to see which installed coding agent has a clean 5-hour window ready right now.
3. **Set your plan & calibrate in 1 click:** Pick `⚙ Plan / Billing` (`$20 / $100 / $200` flat subscription vs. `Paid API`) on each card, and click **`⚡ Hit Limit Now`** once if an agent ever rate-limits you—your real ceiling is learned automatically.

---

## When You Need This

| Your Situation | What You Get |
| :--- | :--- |
| **Mid-task 5-hour lockout:** Your primary coding agent pauses your session for hours in the middle of a feature. | Exact **5h Reset countdown** (`Resets in 1h 42m`) plus a live top banner pointing to your freshest installed backup agent. |
| **Paying for 3–4 AI plans (\$60–\$200/mo):** You keep several subscriptions active without knowing which ones carry your daily work. | Side-by-side **API Value & ROI** on every subscription card (`Plan $20/mo · 5.9× ROI`) vs. real **Spent \$** on metered API keys. |
| **Concerned about extensions risking your account:** Tools that probe internal ports, read browser cookies, or send automated wake-up prompts can trigger account flags. | **100% passive local reading.** Zero credential access, zero system keychain prompts, and zero background pings. |
| **Tired of misleading "40% left" right before a block:** Uncalibrated progress bars guess blindly when model weights shift. | **Honest 1-click calibration:** displays factual reset timers and session load out of the box, then tracks `% remaining` once calibrated to your real limit via **`⚡ Hit Limit Now`** or **`🎚 Sync %`**. |

---

## Key Features

- **5 Leading AI Ecosystems on One Shelf:**
  - **Claude Code** — tracks 5-hour rolling session windows, prompt cache efficiency, and exact reset times from standard local session records.
  - **Google Gemini / Antigravity** — tracks local `Antigravity` and `Gemini CLI` 5-hour windows with full input, cached context, and reasoning breakdowns.
  - **OpenAI Codex** — tracks local `Codex` 5-hour windows, cached tokens, and reasoning load with zero network overhead.
  - **Cursor** — tracks monthly cycle usage automatically from local agent sessions out of the box, paired with optional 1-click **`Sync usage.csv`** for cent-exact billing reconciliation.
  - **GitHub Copilot** — tracks monthly `Chat & Agent` turns, token volume, and metered `AI Credits`.
- **Clear Separation of Flat Subscriptions vs. Metered Spend:**
  - **Subscription Mode (default):** never displays alarming dollar charges in your Status Bar; frames usage on the shelf as **included plan value & ROI** (`Plan $20/mo (Included)`).
  - **Paid API / Overages Mode:** displays direct daily and 7-day metered spend (`Spent Today: $1.85`).
- **Left Activity Bar Gauge + 3 Status Bar Styles (`tokenLimitsMonitor.statusBarMode`):**
  - Left `Activity Bar` gauge icon (`0 MB` idle memory) + `leader`, `trafficLight`, or `minimal` bottom Status Bar indicator.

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
- `Hit Limit Now (Learn My Quota Ceiling)` (`tokenLimitsMonitor.hitLimitNow`)
- `Sync Cursor usage.csv (Exact Match)` (`tokenLimitsMonitor.importCursorCsv`)
- `Refresh Local AI Telemetry` (`tokenLimitsMonitor.refresh`)

---

*Built by **[PrySky Labs](https://prysky.com)**. Independent developer utility; not affiliated with or endorsed by Anthropic, OpenAI, Google, Anysphere, or GitHub.*
