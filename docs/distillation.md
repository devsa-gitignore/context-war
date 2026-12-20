# How the rules improve over time

The deployed service never changes its own rules. Improvement is an offline loop that a person reviews.

1. **Collect.** Run the eval with the LLM fallback on and logging enabled:

   ```powershell
   cd backend; $env:CONTEXT_WAR_LOG_FALLBACKS = "1"; .venv\Scripts\python -m eval.run_eval --llm
   ```

   Every record the rules could not read, and the LLM re-read, is appended to `backend/logs/fallback.jsonl`.
2. **Propose.** `python -m eval.distill propose` groups those records by what the LLM recognised (pending notice, correction, waiver, informal or official source, draft or final) and proposes the shortest phrase shared by at least two of them that does not already appear in the eval set and does not reverse the meaning ("no longer pending" is never proposed).
3. **Review.** `python -m eval.distill review` shows each phrase with its examples; you accept, reject or skip.
4. **Promote.** `python -m eval.distill promote` adds the accepted phrases to `backend/config/patterns.json`, re-runs every eval case with the LLM off, and keeps the change only if no case that passed before now fails. Otherwise the file is restored byte for byte. Each promotion is recorded in `eval/results/history.jsonl` with the new share of cases solved without the LLM, which the Eval page charts.

Add a few cases with unusual wording to `backend/eval/cases/` before each round so the gate has something new to protect.
