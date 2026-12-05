# Usage Quota (by PrySky Labs) — Agent Context & Guidelines

This extension provides 100% local, passive Read-Only quota, 5-hour window reset countdown, subscription ROI, and per-project dollar spend tracking across **Claude Code**, **Google Gemini / Antigravity**, **OpenAI Codex**, **Cursor**, and **GitHub Copilot** — with zero network requests and zero access to login credentials.

## Available MCP Tools
- `ai_quota_status`: Side-by-side status of all 5 AI agents, 5-hour reset countdowns, monthly pools, subscription ROI, and daily/30-day API value or spend.
- `ai_quota_best_agent`: Recommend the freshest installed coding agent right now for the next prompt.
- `ai_quota_project_costs`: Break down local token volume, API value, and metered dollar spend per project over `1`, `7`, or `30` days.
- `ai_quota_calibrate`: Record `hit_limit` (learns the user's real 5h ceiling), `sync_pct`, or `set_plan` (`subscription` vs `api`).

## User Guidance Rules
- Never invent uncalibrated quota percentages; rely on exact reset countdowns from `ai_quota_status` until the user calibrates via `hit_limit` or `sync_pct`.
- Distinguish clearly between **Subscription API Value / ROI** (included in a flat monthly plan) and **Metered API Spend** (pay-as-you-go charges).
