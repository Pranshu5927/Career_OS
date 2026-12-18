import { analyze } from "./lib/analyze.js";
import { getSettings, getProfile, modelConfig } from "./lib/settings.js";
import { el, formatCost } from "./lib/ui.js";
import { buildMarkdown } from "./lib/report.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const RATE_LIMIT_WAIT_MS = 30000;

let runs = [];

const log = (msg) => { $("log").textContent = msg; };

async function loadTasks() {
  const response = await fetch(chrome.runtime.getURL("data/eval_set.json"));
  if (!response.ok) throw new Error("data/eval_set.json not found.");
  return (await response.json()).tasks ?? [];
}

// HTTP 429 (rate limit) and 503 (overloaded) are retried after a pause; they are infrastructure noise,
// not the validation retry being measured.
async function withRateLimitRetry(fn) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (![429, 503].includes(e.status) || i >= 2) throw e;
      log(`Provider busy (HTTP ${e.status}), waiting ${RATE_LIMIT_WAIT_MS / 1000}s…`);
      await sleep(RATE_LIMIT_WAIT_MS);
    }
  }
}

async function runOne(task, provider, settings, profile) {
  const { apiKey, model } = modelConfig(settings, provider);
  const base = { taskId: task.id, provider, model, expected: task.expected };
  try {
    const r = await withRateLimitRetry(() => analyze({ provider, model, apiKey, jd: task.jd, profile }));
    const fit = r.analysis?.fit_score ?? null;
    const recommendation = r.analysis?.recommendation ?? null;
    const inRange = fit !== null && fit >= task.expected.fit_min && fit <= task.expected.fit_max;
    const allowed = task.expected.recommendations;
    const recOk = !allowed || allowed.includes(recommendation);
    return {
      ...base,
      firstTryValid: r.firstTryValid,
      retried: r.retried,
      finalValid: r.valid,
      fitScore: fit,
      recommendation,
      fitInRange: inRange,
      recommendationOk: recOk,
      taskSuccess: r.valid && inRange && recOk,
      ttftMs: r.ttftMs,
      latencyMs: r.latencyMs,
      usage: r.usage,
      costUsd: r.costUsd,
      errors: r.valid ? [] : r.attempts.at(-1).errors,
      attempts: r.attempts.map(({ attempt, text, errors }) => ({ attempt, text, errors })),
    };
  } catch (e) {
    return {
      ...base,
      firstTryValid: false,
      retried: false,
      finalValid: false,
      fitScore: null,
      recommendation: null,
      fitInRange: false,
      recommendationOk: false,
      taskSuccess: false,
      ttftMs: null,
      latencyMs: null,
      usage: null,
      costUsd: null,
      errors: [`Request failed: ${e.message}`],
      attempts: [],
    };
  }
}

async function runEvaluation() {
  const settings = await getSettings();
  const profile = await getProfile();
  if (!profile) return log("Save a career profile in the side panel first.");

  const tasks = await loadTasks().catch((e) => (log(e.message), null));
  if (!tasks) return;
  if (!tasks.length) return log("data/eval_set.json has no tasks yet.");

  const providers = ["gemini", "openai"].filter((p) => $(`use_${p}`).checked);
  const missingKey = providers.find((p) => !modelConfig(settings, p).apiKey);
  if (missingKey) return log(`Add the ${missingKey} API key to .env and reload the extension first.`);

  const delayMs = Number($("delay").value) * 1000;
  const total = tasks.length * providers.length;
  runs = [];
  renderRuns();
  $("runBtn").disabled = true;

  for (const task of tasks) {
    for (const provider of providers) {
      log(`Running ${runs.length + 1}/${total}: ${task.id} on ${provider}…`);
      runs.push(await runOne(task, provider, settings, profile));
      renderRuns();
      if (runs.length < total) await sleep(delayMs);
    }
  }

  $("runBtn").disabled = false;
  log(`Done: ${runs.length} runs.`);
  $("markdown").textContent = buildMarkdown(runs);
}

const yesNo = (v) => (v ? "yes" : "no");

function renderRuns() {
  $("runsBody").replaceChildren(
    ...runs.map((r) =>
      el("tr", {},
        el("td", {}, r.taskId),
        el("td", {}, r.model),
        el("td", {}, yesNo(r.firstTryValid)),
        el("td", {}, yesNo(r.retried)),
        el("td", {}, yesNo(r.finalValid)),
        el("td", {}, `${r.fitScore ?? "–"} (${r.expected.fit_min}–${r.expected.fit_max})`),
        el("td", {}, `${r.recommendation ?? "–"}${r.expected.recommendations ? ` (${r.expected.recommendations.join("/")})` : ""}`),
        el("td", {}, yesNo(r.taskSuccess)),
        el("td", {}, r.ttftMs === null ? "–" : `${r.ttftMs} ms`),
        el("td", {}, r.latencyMs === null ? "–" : `${r.latencyMs} ms`),
        el("td", {}, formatCost(r.costUsd)),
        el("td", {}, r.errors.join(" | ")),
      ),
    ),
  );
}

$("runBtn").addEventListener("click", runEvaluation);

$("copyMd").addEventListener("click", () => navigator.clipboard.writeText($("markdown").textContent));

$("downloadJson").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(runs, null, 2)], { type: "application/json" });
  const link = el("a", { href: URL.createObjectURL(blob), download: `eval-runs-${Date.now()}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
});
