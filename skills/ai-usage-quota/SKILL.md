---
name: ai-usage-quota
description: Check live 5-hour session reset countdowns, monthly model quotas, freshest available backup AI agent, subscription ROI, and per-project dollar spend across Claude Code, Gemini / Antigravity, OpenAI Codex, Cursor, and GitHub Copilot (100% locally, zero ban risk). Use whenever the user asks about AI quota, remaining 5h window, rate limits, subscription ROI, AI spend per project, or which agent to switch to.
---

# Usage Quota Skill (by PrySky Labs)

Use the `token-limits-monitor` MCP tools to inspect 100% local AI session telemetry with zero network calls and zero account risk:

1. **Full Multi-Agent Comparison (`ai_quota_status`):**
   - Call `ai_quota_status` when the user asks how much quota or time is left in their 5-hour windows, how much their subscriptions delivered in API value (`ROI`), or wants an overview across **Claude Code**, **Gemini / Antigravity**, **OpenAI Codex**, **Cursor**, and **GitHub Copilot**.
2. **Switch Recommendation (`ai_quota_best_agent`):**
   - Call `ai_quota_best_agent` when an agent is near its limit or rate-limited and the user asks which installed agent has the freshest 5-hour window for the next task.
3. **Per-Project Dollar & Token Breakdown (`ai_quota_project_costs`):**
   - Call `ai_quota_project_costs` (`days: 1`, `7`, or `30`) when the user asks how much AI spend or token volume went into specific projects or client repositories.
4. **1-Click Limit Calibration & Plan Setup (`ai_quota_calibrate`):**
   - Call `ai_quota_calibrate` with `action: "hit_limit"` when the user reports an agent just hit its 5-hour limit (teaches the exact personal ceiling), `action: "sync_pct"` to sync a percentage shown in settings, or `action: "set_plan"` to switch an agent between flat `subscription` (`$0/$10/$20/$100/$200`) and metered `api` spend.
