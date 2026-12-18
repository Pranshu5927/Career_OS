# Career OS – JD Analyzer

A Chrome side-panel extension that compares a job description against a structured career profile and returns a validated JSON fit analysis: fit score, recommendation, matched and missing skills, the experiences that back each match, and what to emphasise in a tailored resume.

Built for EAG V4 Assignment 2. It is the first module of **Career OS**, a personal assistant for the whole job-search lifecycle.

**Results:** [RESULTS.md](RESULTS.md) (10 job descriptions × 2 models: `gemini-3.5-flash-lite` and `gpt-5.4-mini`).

## What it does

- **Two model providers** (Gemini and OpenAI) behind one adapter interface ([lib/providers.js](career-os-extension/lib/providers.js)).
- **Streaming:** the reply is shown as it arrives, over Server-Sent Events ([lib/sse.js](career-os-extension/lib/sse.js)).
- **JSON schema + validation:** each reply is checked for types, allowed values and fit score range. Every cited experience ID must exist in the profile, which guards against invented experience ([lib/schema.js](career-os-extension/lib/schema.js)).
- **One retry:** if validation fails, the model gets its reply back with the exact errors and one chance to fix it ([lib/analyze.js](career-os-extension/lib/analyze.js)).
- **Evaluation runner:** runs the task set in [data/eval_set.json](career-os-extension/data/eval_set.json) on both models and reports task success, valid-JSON rate, retries, time to first token, latency and cost ([eval.js](career-os-extension/eval.js)).

## Setup

1. Copy `career-os-extension/.env.example` to `career-os-extension/.env` and add your `GEMINI_API_KEY` and `OPENAI_API_KEY`. `.env` is git-ignored.
2. Create `career-os-extension/data/profile.json` with your own career profile. Use [profile.example.json](career-os-extension/data/profile.example.json) as the format: each experience needs a unique `id`.
3. In Chrome, open `chrome://extensions`, enable Developer mode, click **Load unpacked**, and select the `career-os-extension` folder.
4. Click the extension icon to open the side panel. Under **Career profile**, click **Load data/profile.json**, then **Save profile**.
5. Paste a job description (or click **Grab from page** on a job posting), choose a model, and click **Analyze**.
6. To reproduce the results, click **Open evaluation runner** at the bottom of the side panel, then **Run evaluation**.

## Project structure

```
career-os-extension/
  manifest.json        Chrome MV3 manifest (side panel)
  sidepanel.html/js    Main UI
  eval.html/js         Evaluation runner
  lib/
    providers.js       Gemini + OpenAI streaming adapters
    sse.js             Server-Sent Events reader
    schema.js          Output schema and validator
    prompt.js          System, user and retry prompts
    analyze.js         Stream -> validate -> retry once -> metrics
    report.js          Results tables (Markdown)
    pricing.js         Per-model token prices for cost estimates
    settings.js        Reads .env and the saved profile
  data/
    eval_set.json      Baseline task set with human-labelled expected fit
    profile.example.json
results/eval-runs.json Per-run metrics behind RESULTS.md
```
