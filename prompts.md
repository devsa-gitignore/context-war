# Context War — v0 Skeleton Prototype Prompt

> Prompt used to scaffold the initial **Context War** skeleton prototype in v0 (pipeline architecture, UI design system, and target backend stack).

---

## Pipeline Architecture

| Layer | Input → Output | Tokens | Extra Audit / Feature Output |
| --- | --- | :---: | --- |
| L1 · Filter | `30 docs` → `8–12 candidates` | 0 | Tags dropped docs as `Wrong Student`, `Wrong Drive`, or `Unrelated Noise` |
| L2 · Rules | Candidates + `patterns.json` → `Norm`/`Fact` + decision + confidence | 0 | Tags `Superseded by DX`, `Unverified Claim`, `Matched Distilled Rule (id)` |
| L3 · LLM | `8–12 candidates` + L2 tags → strict JSON proof | 1 call (only if gated) | Tags `New Phrase Logged for Distillation` + appends to `fallback_patterns.jsonl` |
| L4 · Pruner | Candidate proof → validated `1–5 IDs` | 0 | Tags `Pruned to Protect Score` + exact `+X.X F1 pts saved` |
| Offline Distiller | `fallback_patterns.jsonl` + `eval/cases.json` → `patterns.json` | 0 runtime | Blocks promotion if negation-unsafe or causes any eval regression |

## UI Prompt

for ui

Design a web dashboard UI for **"Context War"** — a campus placement eligibility & minimal-evidence verification engine that reads 30 short records, resolves policy/authority conflicts, and cites at most 5 minimal proof records.

**Aesthetic & Design System**
- **Vibe:** Editorial, calm, tactile bento dashboard — warm, sharp, and playful without looking cluttered or "generic dark AI neon."
- **Surface & Shell:** Warm cream outer canvas (`#F7F4F0`), pure white inner widget cards (`#FFFFFF`), `20px–24px` rounded corners, zero heavy drop shadows. Use subtle `1.5px solid #1F2024` borders only on highlighted pastel cards and active controls.
- **Navigation:** A slim, fixed dark charcoal left icon rail (`#1F2024`, ~68px wide) with crisp line icons and a sunny-yellow (`#FFD866`) rounded-square active indicator. Rail views: *Case Runner*, *30-Doc Ledger*, *Distillation Rules*, *Eval Suite*.
- **Typography:** `Plus Jakarta Sans` (or `Inter`) for headings/UI with generous whitespace and tight headline tracking; `JetBrains Mono` strictly for document IDs (`D1`, `D5`), JSON output, and telemetry numbers (`9ms`, `80%`, `+8.6 pts`).
- **Accent & Semantic Pastel Palette** (every color maps to a real engine state):
  - **Dark Charcoal (`#1F2024`)** — Primary verdict spotlight card, active filter pill, icon rail.
  - **Coral Orange (`#F46036`)** — Primary action buttons (`Re-run`, search icon button, disqualifier highlight).
  - **Sunny Yellow (`#FFD866`)** — Active nav highlight, distilled-rule badges, superseded highlights.
  - **Mint Pastel (`#D4F3E5`)** — `Cited Proof` records & `ELIGIBLE` state.
  - **Lavender Pastel (`#DFD9FC`)** — `Pruned to Protect Score` records (saves F1 points).
  - **Sky Blue Pastel (`#CBE8FD`)** — Active final policy / norm rules.
  - **Blush / Soft Peach (`#F7C8CD` / `#FADAC0`)** — `Unverified Claim` / informal or injection-flagged records.
  - **Warm Neutral (`#ECE8E2`)** — `Wrong Student / Drive` & `Unrelated Noise`.

**Top Bar**
- Left: Clean greeting-style page title (`Context War`) + subtitle showing active case (e.g., `Case: Nexa · Asha K. — 30 records loaded`).
- Right: Pill-shaped search bar with a circular coral search button (`Search D1–D30 or keywords…`), Case Selector pill, and outlined `Reset to Baseline` button.

**Main Dashboard Bento Layout (2-column body)**

1. **Top Row — 3-Widget Overview**
   - **Widget A (Warm Greige card — Compression Bubble Visual):** Three soft-glowing overlapping proportional circles comparing `30 Total Docs` (amber/yellow) → `8 Candidates` (charcoal) → `3 Cited Proof` (coral/mint) with legend showing tokens saved (`73% saved · Deterministic · 9ms`).
   - **Widget B (Dark Charcoal Spotlight Card — Verdict & Flip Action):** The single high-contrast `#1F2024` hero card. Displays a sunny-yellow mode pill (`Deterministic` or `Hybrid LLM` or `Offline Fallback`), bold verdict headline (`ELIGIBLE` / `INELIGIBLE` / `INSUFFICIENT INFO`), exact API JSON snippet (`["D1", "D3", "D5"]`), F1 citation counter, and a full-width bright coral (`#F46036`) button (`Flip One Fact / Re-run`).
   - **Widget C (Crisp White Card — Score & Evidence Slots):** Circular progress ring showing estimated Evidence Score (`60 / 60`), paired directly below with a **5-slot segmented tick-bar meter** showing `3 / 5 citations used` (hard contest cap).

2. **Conditional Before vs. After Diff Strip (slides in cleanly after any edit)**
   - Compact card with `1.5px` charcoal border showing: `Decision: [ELIGIBLE] → [INELIGIBLE]`, `Evidence: [D1][D3][D5] → [D1][D5]`, highlighted delta chip (`−D3 Pruned to Protect Score · +12.0 pts`), edited doc tag (`D5 EDITED`), latency before/after, and `Undo Edit` link.

3. **Main Left Column — Minimal Proof Cards + 30-Record Ledger**
   - **Minimal Proof Grid (top):** Up to 5 pastel cards with `1.5px` charcoal borders representing the exact cited proof docs (`D1`, `D3`, `D5`), showing Doc ID badge, authority rank (`Rank 3 · Final`), 1-sentence excerpt, rule origin chip (`Handwritten` or yellow `Distilled Rule`), and a compact `Edit` button.
   - **30-Record Ledger Table (below):** Crisp white container with category filter pills at top right (`All` in solid black, plus `Cited`, `Superseded`, `Pruned`, `Unverified`, `Noise`). Clean divider rows showing: Doc ID + short snippet, **`Why Was This Ignored?` colored status pill** (e.g., `Superseded by D1`, `Unverified Claim`, `Pruned to Protect Score`, `Wrong Student`), exact F1 impact (`+8.6 pts saved`), and inline `Edit` action.
   - **Click-to-Inspect Popover:** Clicking any ignored pill expands a crisp 1-line explanation + the exact formula math (`120 × k / (2k + 1)` showing points saved by excluding this doc).

4. **Right Rail — Context Health & Distillation Status**
   - **Compact Stacked-Bar Chart Card:** Breakdown of the 30 records across categories (`Cited`, `Superseded`, `Pruned`, `Unverified`, `Noise`) using the semantic pastel palette.
   - **Distillation Tracker Card (compact white card with orange vertical tick-bar):** Shows `Rules Active: 42 (14 distilled)`, segmented orange tick progress bar for local deterministic coverage (e.g., `82% handled locally · 0 tokens`), and a subtle footer indicator (`3 new fallback phrases logged for offline distillation`).
   - **Strict API Response Toggle:** Small collapsible monospace card showing the exact grader output from `POST /api/context-war`: `{ "decision": "eligible", "evidence": ["D1", "D3", "D5"] }`.

5. **"Flip One Fact" Inline Drawer / Modal**
   - Triggered by clicking `Edit` on any doc card or row. Features editable record text with clickable highlighted numeric tokens (`7.2`, `0`, `7.0`), plus 1-click mutation chips: `Disable / Enable`, `Draft ↔ Final`, `Official ↔ Informal Email`. Primary coral button: `Re-run & Compare`.

**Interaction & Polish Notes**
- Keep text dense-free and scannable; rely on pills, subtle borders, and generous padding (`20px–24px`).
- Smooth transitions when a doc moves from `Cited Proof` → `Pruned to Protect Score` after a single-fact flip.
- Desktop-first responsive layout (`1440px` optimal, cleanly stacks to tablet/mobile).

## STACK

| Layer | Pick | Role |
| --- | --- | --- |
| API & Validation | Python + FastAPI + Pydantic v2 + `uvicorn` | `POST /api/context-war` (strict JSON) + `POST /api/context-war/trace` (audit metadata, pills, F1 math). Enforces distinct valid IDs and `1 ≤ len ≤ 5`. |
| L1 · Filter | Pure Python (`re`) | Target entity + alias map (`Name ↔ Roll/ID`), global circular retention, transitive ID links (≤ 2 hops). |
| L2 · Rule Engine | Pure Python + `config/patterns.json` | Injection/persuasion sanitizer, authority ranking (4→1), typed `NormRecord`/`FactRecord` solver, negation guard, confidence gate. |
| L3 · LLM Waterfall | `httpx` (async REST, 4–5s timeout) | Groq → Gemini Flash-Lite → OpenRouter (optional) → L2 offline fallback. No heavy SDKs or LangChain. |
| Cache & Logs | In-memory dict (`hashlib` SHA-256) + JSONL | Zero database. Runtime caches `(Q + docs)`, reads `patterns.json` read-only, appends L3 misses to `logs/fallback_patterns.jsonl`. |
| L4 · Pruner | Pure Python | Dedupe, strip unknown IDs, drop superseded (unless delta base), disqualifier short-circuit, preserve conflict pairs, exact F1-saved calculation. |
| Eval & Distillation | `pytest` + `eval/run_eval.py` + `eval/distill.py` | Exact contest scoring (`40 + 60 × F1`) on paired single-fact flips + negation/0-regression gate before promoting rules into `patterns.json`. |
| Packaging | `uv` (or `pip`) + `Dockerfile` | Single lightweight container for deployment/judging. |


