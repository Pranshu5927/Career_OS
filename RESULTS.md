# Evaluation results

Baseline task set: 10 job descriptions × 2 models, run with the extension evaluation page (`career-os-extension/eval.html`). Raw per-run metrics: [results/eval-runs.json](results/eval-runs.json).

## Summary

| Model | Runs | API errors | Task success | Valid JSON (1st try) | Valid JSON (after 1 retry) | Retries used | Avg time to first token | Avg latency | Avg cost / task | Total cost |
|---|---|---|---|---|---|---|---|---|---|---|
| gemini-3.5-flash-lite | 10 | 1 | 70% | 80% | 90% | 1 | 3.16 s | 28.16 s | $0.00286 | $0.02575 |
| gpt-5.4-mini | 10 | 1 | 50% | 90% | 90% | 0 | 1.24 s | 5.83 s | $0.00569 | $0.05123 |

- **Task success** = final reply passes schema validation AND fit_score falls inside the human-labelled expected range AND (where the task lists them) the recommendation is one of the allowed values.
- **API errors** = runs where the provider returned an HTTP error (e.g. 503 overloaded) and no reply was produced. They count as failures in every percentage column.
- Latency and cost averages are over runs that produced a reply. Cost uses paid-tier list prices from lib/pricing.js, even where a free tier was used.
- Task set: 10 job-description summaries (data/eval_set.json) against one career profile.

## Findings

1. **Gemini was right more often (70% vs 50% task success), but tends to over-score.** It rated the two AI-engineering roles 9/10 (H2O.ai, Maersk) against expected ranges of 6–8. GPT-5.4-mini leaned the other way and under-scored the senior financial-services roles (Airwallex Lending 6 vs 7–9, Grab Senior DS 6 vs 7–8, Airwallex Onboarding 5 vs 6–8).
2. **GPT-5.4-mini failed the deliberate poor-fit test.** For the DataOps / platform-engineering role (expected 1–3, "skip") it returned 5 and "apply_with_tailoring". Gemini's run on this task hit an HTTP 503, so Gemini was not tested on it in this run.
3. **The one retry recovered a cut-off stream.** Gemini's first reply on task 01 ended after `{ "`, and the validator rejected it as unparseable JSON. The retry produced a valid reply (fit 9, inside the expected 8–9). No run failed schema rules on content (bad enums, invented experience IDs); every reply that completed was well-formed.
4. **GPT-5.4-mini is much faster; Gemini is about half the cost.** Time to first token was 1.2 s vs 3.2 s, and total latency 5.8 s vs 28.2 s, with similar output lengths (~800 tokens). At list prices Gemini cost about $0.003 per task vs $0.006.
5. **Two runs were lost to provider overload (HTTP 503), one per model.** They count as failures above. The runner now waits and retries on 503 as well as 429, so future runs should not lose tasks this way.

## Limitations

- 10 tasks, one run per task per model: no measure yet of score variance between runs.
- Job descriptions are condensed summaries of real postings, not the full text.
- Expected fit ranges are one person's judgement (the candidate's).
- `gemini-3.5-flash-lite` was used because older Gemini Flash models were retired or overloaded at build time.
- `eval-runs.json` holds per-run metrics and validation errors only; model reply text is omitted because it quotes the private career profile.

## Per-run results

| Task | Model | Valid 1st try | Retried | Final valid | Fit (expected) | Recommendation (allowed) | Task success | First token | Latency | Cost | Errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 01_grab_ds_payments | gemini-3.5-flash-lite | no | yes | yes | 9 (8–9) | apply (apply/apply_with_tailoring) | yes | 3.61 s | 17.01 s | $0.00369 |  |
| 01_grab_ds_payments | gpt-5.4-mini | yes | no | yes | 8 (8–9) | apply_with_tailoring (apply/apply_with_tailoring) | yes | 1.88 s | 6.44 s | $0.00610 |  |
| 02_airwallex_sds_lending | gemini-3.5-flash-lite | yes | no | yes | 8 (7–9) | apply_with_tailoring (apply/apply_with_tailoring) | yes | 1.92 s | 32.13 s | $0.00268 |  |
| 02_airwallex_sds_lending | gpt-5.4-mini | yes | no | yes | 6 (7–9) | apply_with_tailoring (apply/apply_with_tailoring) | no | 1.30 s | 5.80 s | $0.00594 |  |
| 03_grab_sds_finserv | gemini-3.5-flash-lite | yes | no | yes | 7 (7–8) | apply_with_tailoring (apply/apply_with_tailoring) | yes | 5.62 s | 24.08 s | $0.00284 |  |
| 03_grab_sds_finserv | gpt-5.4-mini | yes | no | yes | 6 (7–8) | stretch (apply/apply_with_tailoring) | no | 1.15 s | 4.84 s | $0.00495 |  |
| 04_h2o_ai_engineer | gemini-3.5-flash-lite | yes | no | yes | 9 (6–8) | apply | no | 1.52 s | 27.02 s | $0.00301 |  |
| 04_h2o_ai_engineer | gpt-5.4-mini | yes | no | yes | 8 (6–8) | apply_with_tailoring | yes | 1.46 s | 6.61 s | $0.00534 |  |
| 05_airwallex_sds_onboarding | gemini-3.5-flash-lite | yes | no | yes | 7 (6–8) | apply_with_tailoring | yes | 7.49 s | 30.32 s | $0.00274 |  |
| 05_airwallex_sds_onboarding | gpt-5.4-mini | yes | no | yes | 5 (6–8) | stretch | no | 1.14 s | 6.17 s | $0.00583 |  |
| 06_maersk_ai_ml_engineer | gemini-3.5-flash-lite | yes | no | yes | 9 (6–8) | apply | no | 2.37 s | 31.24 s | $0.00270 |  |
| 06_maersk_ai_ml_engineer | gpt-5.4-mini | yes | no | yes | 7 (6–8) | apply_with_tailoring | yes | 1.29 s | 6.00 s | $0.00541 |  |
| 07_grab_sds_transaction_platform | gemini-3.5-flash-lite | yes | no | yes | 7 (5–7) | apply_with_tailoring | yes | 1.45 s | 31.63 s | $0.00301 |  |
| 07_grab_sds_transaction_platform | gpt-5.4-mini | yes | no | yes | 6 (5–7) | stretch | yes | 0.90 s | 5.68 s | $0.00600 |  |
| 08_amgen_mle | gemini-3.5-flash-lite | yes | no | yes | 6 (4–6) | stretch (stretch/skip/apply_with_tailoring) | yes | 1.91 s | 43.64 s | $0.00306 |  |
| 08_amgen_mle | gpt-5.4-mini | yes | no | yes | 5 (4–6) | stretch (stretch/skip/apply_with_tailoring) | yes | 1.15 s | 5.33 s | $0.00600 |  |
| 09_airwallex_sds_regulatory | gemini-3.5-flash-lite | yes | no | yes | 5 (3–5) | stretch (stretch/skip) | yes | 2.55 s | 16.37 s | $0.00202 |  |
| 09_airwallex_sds_regulatory | gpt-5.4-mini | no | no | no | – (3–5) | – (stretch/skip) | no | – | – | – | Request failed: HTTP 503: { |
| 10_michaelpage_dataops | gemini-3.5-flash-lite | no | no | no | – (1–3) | – (skip) | no | – | – | – | Request failed: HTTP 503: { |
| 10_michaelpage_dataops | gpt-5.4-mini | yes | no | yes | 5 (1–3) | apply_with_tailoring (skip) | no | 0.88 s | 5.55 s | $0.00565 |  |
