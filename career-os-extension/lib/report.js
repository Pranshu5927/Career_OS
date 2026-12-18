const pct = (count, n) => (n ? `${Math.round((100 * count) / n)}%` : "–");
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const seconds = (ms) => (ms === null ? "–" : `${(ms / 1000).toFixed(2)} s`);
const money = (usd) => (usd === null ? "–" : `$${usd.toFixed(5)}`);

// Runs that never got a model reply (HTTP errors such as 503 overload) have latencyMs === null.
const isApiError = (r) => r.latencyMs === null;

export function buildMarkdown(allRuns) {
  const byModel = Map.groupBy(allRuns, (r) => r.model);
  const lines = [
    "| Model | Runs | API errors | Task success | Valid JSON (1st try) | Valid JSON (after 1 retry) | Retries used | Avg time to first token | Avg latency | Avg cost / task | Total cost |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [model, rs] of byModel) {
    const n = rs.length;
    const answered = rs.filter((r) => !isApiError(r));
    const costs = answered.map((r) => r.costUsd).filter((c) => c !== null);
    const total = costs.length ? costs.reduce((a, b) => a + b, 0) : null;
    lines.push(
      `| ${model} | ${n} | ${n - answered.length} | ${pct(rs.filter((r) => r.taskSuccess).length, n)} | ${pct(rs.filter((r) => r.firstTryValid).length, n)} | ${pct(rs.filter((r) => r.finalValid).length, n)} | ${rs.filter((r) => r.retried).length} | ${seconds(mean(answered.map((r) => r.ttftMs).filter((v) => v !== null)))} | ${seconds(mean(answered.map((r) => r.latencyMs)))} | ${money(total === null ? null : total / costs.length)} | ${money(total)} |`,
    );
  }
  lines.push(
    "",
    "- **Task success** = final reply passes schema validation AND fit_score falls inside the human-labelled expected range AND (where the task lists them) the recommendation is one of the allowed values.",
    "- **API errors** = runs where the provider returned an HTTP error (e.g. 503 overloaded) and no reply was produced. They count as failures in every percentage column.",
    "- Latency and cost averages are over runs that produced a reply. Cost uses paid-tier list prices from lib/pricing.js, even where a free tier was used.",
    "- Task set: 10 job-description summaries (data/eval_set.json) against one career profile.",
  );
  return lines.join("\n");
}

export function buildRunsTable(allRuns) {
  const yesNo = (v) => (v ? "yes" : "no");
  const lines = [
    "| Task | Model | Valid 1st try | Retried | Final valid | Fit (expected) | Recommendation (allowed) | Task success | First token | Latency | Cost | Errors |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of allRuns) {
    const allowed = r.expected.recommendations ? ` (${r.expected.recommendations.join("/")})` : "";
    const errors = r.errors.map((e) => e.split("\n")[0].replaceAll("|", "\\|")).join("; ");
    lines.push(
      `| ${r.taskId} | ${r.model} | ${yesNo(r.firstTryValid)} | ${yesNo(r.retried)} | ${yesNo(r.finalValid)} | ${r.fitScore ?? "–"} (${r.expected.fit_min}–${r.expected.fit_max}) | ${r.recommendation ?? "–"}${allowed} | ${yesNo(r.taskSuccess)} | ${seconds(r.ttftMs)} | ${seconds(r.latencyMs)} | ${money(r.costUsd)} | ${errors} |`,
    );
  }
  return lines.join("\n");
}
