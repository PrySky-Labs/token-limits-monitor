# Changelog

All notable changes to **Usage Quota** are documented in this file.

## [1.1.29] - 2027-01-01
### Added
- **5-Hour Quota Burn-Rate Forecast & Deterministic UTC Offset Helper:** Added `computeWindowBurnRate` (`-%/h`, ETA to `0%`, and pre-reset exhaustion detection under Law #1 zero-fake-% guards) plus deterministic ASCII `formatLocalUtcOffsetTag`.
- **Alibaba Qoder CLI (`~/.qoder`) Read-Only Session Accounting:** Added `parseQoderSessionFile` and automatic `~/.qoder/{projects,sessions}` scanning (`Qwen Coder` pricing and Slot 5 title switching) with strict credential-file exclusion.
- **Antigravity CLI (`v1.6.5+`) `model.quota_bucket` Support:** Unwraps structured `model` objects and routes active pool selection via `quotaBucket` metadata before model-name regex fallback.

## [1.1.28] - 2026-12-24
### Added
- **Tencent WorkBuddy / CodeBuddy & Hunyuan Local Session Support:** Added 100% local read-only session telemetry and cumulative step log parsing for **WorkBuddy / CodeBuddy** (`Hunyuan T1` and `Hunyuan TurboS` pricing and active model labels) with cross-source `requestId` deduplication and zero credential file access.

## [1.1.27] - 2026-12-23
### Added
- **Direct Antigravity CLI (`agy usage`) 5-Hour & Weekly Quota Support:** Automatically reads exact remaining quota percentages and reset times from local Antigravity CLI (`v1.5.22+`) across both **Gemini** and **Claude / GPT** model pools, with active-pool selection and early `< 20%` weekly bottleneck alerts in CLI and MCP status snapshots.

## [1.1.26] - 2026-12-22
### Added
- **Claude Opus 5.6 & Sonnet 5.6 Model Pricing & Active Model Labels:** Updated local session cost accounting, prompt-cache valuation, and active model labels for **Claude Code** (`Claude Opus 5.6` and `Claude Sonnet 5.6`), while preserving exact historical rates for earlier Opus and Sonnet generations.

## [1.1.24] - 2026-12-16
### Added
- **Shared ChatGPT + Codex Pool Notice & Reasoning Burn Weight:** Added explicit `Shared ChatGPT + Codex subscription quota pool` visibility on subscription Codex summaries and decoupled reasoning-tier subscription window burn (`learnedCeilingBurnUsd`) from standard API dollar value and 30-day ROI.

## [1.1.19] - 2026-12-09
### Improved
- **Session Window & Package Metadata Consistency:** Refined local session summary alignment and extension manifest metadata across supported desktop and CLI coding environments.

## [1.1.18] - 2026-12-09
### Improved
- **Expanded Product Guide & Troubleshooting FAQ:** Added a dedicated product documentation link, side-by-side tracking architecture comparison, and answers to common 5-hour window, calibration, and subscription ROI questions.

## [1.1.17] - 2026-12-08
### Improved
- **Cross-Workstation Subscription Summary:** Unified side-by-side plan value and monthly quota visibility when multiple AI coding subscriptions (`Claude Code`, `OpenAI Codex`, `Google Gemini / Antigravity`, `Cursor`, `Grok Build`, and `GitHub Copilot`) are active on the same workstation.

## [1.1.16] - 2026-12-08
### Improved
- **Grok Build Environment Compatibility:** Streamlined workspace recognition, model usage attribution, and 5-hour session window alignment across `Grok Build` desktop and CLI workflows.

## [1.1.15] - 2026-12-08
### Improved
- **Platform Integration & Session Discovery Polish:** Refined editor-specific session telemetry matching and workspace label normalization across supported coding environments.

## [1.1.14] - 2026-12-08
### Added
- **Grok Build & Kiro Session Support:** Added automatic local telemetry discovery for `Grok Build` desktop and CLI sessions (with `Grok` model rate calculation and symlink deduplication) and `Kiro for VS Code` workspace sessions.

## [1.1.13] - 2026-12-08
### Improved
- **Session Telemetry Guardrails & Multi-Agent Shelf Polish:** Hardened local session boundary detection and active-window summary stability across Claude Code, OpenAI Codex, GitHub Copilot, Gemini, and Cursor.

## [1.1.12] - 2026-12-05
### Added
- **Active-Agent & Backup Selection (`ai_quota_status` & CLI):** Automatically highlights your active coding agent (`Working Now`), recommends the freshest installed fallback (`Backup Ready`), displays top-2 active window models, and computes 30-day ROI strictly across active subscriptions.

### Improved
- **Sequential JSON-RPC Request Queue:** Serialized incoming `stdio` MCP requests for deterministic calibration and status snapshots.

## [1.1.10] - 2026-12-04
### Added
- **Zero-Dependency MCP Server, Skill & CLI:** Local `stdio` MCP tools (`ai_quota_status`, `ai_quota_best_agent`, `ai_quota_project_costs`, `ai_quota_calibrate`), `ai-usage-quota` skill, and terminal `ai-quota` CLI across `Claude Code`, `Gemini / Antigravity`, `OpenAI Codex`, `Cursor`, and `GitHub Copilot`.
