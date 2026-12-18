import { analyze } from "./lib/analyze.js";
import { getSettings, getProfile, saveProfile, checkProfile, modelConfig } from "./lib/settings.js";
import { el, formatRunStats } from "./lib/ui.js";

const $ = (id) => document.getElementById(id);
const MAX_JD_CHARS = 15000;

async function init() {
  const settings = await getSettings();
  const keyState = (key) => (key ? "key loaded" : "key missing");
  $("configStatus").replaceChildren(
    settings.envFound
      ? el("div", {},
          el("div", {}, `Gemini: ${settings.geminiModel} · ${keyState(settings.geminiKey)}`),
          el("div", {}, `OpenAI: ${settings.openaiModel} · ${keyState(settings.openaiKey)}`),
          el("div", { class: "muted" }, "Edit .env, then reload the extension to apply changes."))
      : el("div", { class: "errors" }, "No .env file found in the extension folder. Copy .env.example to .env and add your keys."),
  );
  if (!settings.envFound || !settings.geminiKey || !settings.openaiKey) $("settingsBox").open = true;

  const profile = await getProfile();
  if (profile) {
    $("profileInput").value = JSON.stringify(profile, null, 2);
    showProfileSummary(profile);
  } else {
    $("profileBox").open = true;
  }
}

function showProfileSummary(profile) {
  $("profileSummary").textContent = `(${profile.experiences.length} experiences)`;
}

$("loadBundledProfile").addEventListener("click", async () => {
  const response = await fetch(chrome.runtime.getURL("data/profile.json")).catch(() => null);
  if (!response?.ok) {
    $("profileStatus").textContent = "No data/profile.json found in the extension folder.";
    return;
  }
  $("profileInput").value = await response.text();
  $("profileStatus").textContent = "Loaded. Review it, then click Save profile.";
});

$("saveProfile").addEventListener("click", async () => {
  let profile;
  try {
    profile = JSON.parse($("profileInput").value);
  } catch (e) {
    $("profileStatus").textContent = `Not valid JSON: ${e.message}`;
    return;
  }
  const errors = checkProfile(profile);
  if (errors.length) {
    $("profileStatus").textContent = errors.join(" ");
    return;
  }
  await saveProfile(profile);
  showProfileSummary(profile);
  $("profileStatus").textContent = "Saved.";
});

$("grabJd").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection().toString().trim() || document.body.innerText,
    });
    $("jdInput").value = result.slice(0, MAX_JD_CHARS);
  } catch (e) {
    $("jdInput").placeholder = `Couldn't read this page (${e.message}). Paste the JD instead.`;
  }
});

$("analyzeBtn").addEventListener("click", async () => {
  const settings = await getSettings();
  const profile = await getProfile();
  const provider = $("providerSelect").value;
  const { apiKey, model } = modelConfig(settings, provider);
  const jd = $("jdInput").value.trim();

  const problem = !apiKey
    ? `Add ${provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"} to .env and reload the extension.`
    : !profile
      ? "Save a career profile first."
      : !jd
        ? "Paste a job description first."
        : null;

  $("runBox").hidden = false;
  $("result").hidden = true;
  $("stream").textContent = "";
  if (problem) {
    $("status").textContent = problem;
    return;
  }

  $("analyzeBtn").disabled = true;
  try {
    const result = await analyze({
      provider,
      model,
      apiKey,
      jd: jd.slice(0, MAX_JD_CHARS),
      profile,
      onAttempt: (attempt, previousErrors) => {
        $("status").textContent = attempt === 1 ? `Streaming from ${model}…` : `Validation failed, retrying once…`;
        if (attempt > 1) {
          $("stream").textContent += `\n\n--- validation errors ---\n${previousErrors.join("\n")}\n--- retry ---\n`;
        }
      },
      onText: (chunk) => {
        $("stream").textContent += chunk;
      },
    });
    $("status").textContent = formatRunStats(result);
    renderResult(result, profile);
  } catch (e) {
    $("status").textContent = `Request failed: ${e.message}`;
  } finally {
    $("analyzeBtn").disabled = false;
  }
});

function renderResult(result, profile) {
  const box = $("result");
  box.replaceChildren();
  box.hidden = false;

  if (!result.valid) {
    box.append(
      el("h2", {}, "Still invalid after retry"),
      el("ul", { class: "errors" }, result.attempts.at(-1).errors.map((e) => el("li", {}, e))),
    );
    return;
  }

  const a = result.analysis;
  const experienceLabel = (id) => {
    const exp = profile.experiences.find((e) => e.id === id);
    return exp ? `${exp.role ?? exp.title ?? id}${exp.company ? ` @ ${exp.company}` : ""}` : id;
  };

  box.append(
    el("div", { class: "headline" },
      el("div", { class: "score" }, `${a.fit_score}`, el("span", {}, "/10")),
      el("div", {},
        el("h2", {}, a.job_title),
        el("div", { class: "muted" }, [a.company, a.seniority].filter(Boolean).join(" · ")),
        el("span", { class: `badge ${a.recommendation}` }, a.recommendation.replaceAll("_", " ")),
      ),
    ),
    el("p", {}, a.summary),
    section("Matched skills", el("div", { class: "chips" },
      a.matched_skills.map((m) => el("span", { class: "chip good", title: m.evidence_ids.map(experienceLabel).join("\n") }, m.skill)))),
    section("Missing skills", el("div", { class: "chips" },
      a.missing_skills.map((s) => el("span", { class: "chip bad" }, s)))),
    section("Relevant experience", el("ul", {},
      a.relevant_experiences.map((r) => el("li", {}, el("strong", {}, experienceLabel(r.experience_id)), ` (${r.experience_id}): ${r.reason}`)))),
    section("Emphasize in your resume", el("ul", {}, a.resume_emphasis.map((s) => el("li", {}, s)))),
    a.red_flags.length ? section("Red flags", el("ul", {}, a.red_flags.map((s) => el("li", {}, s)))) : null,
  );
}

function section(title, body) {
  return el("div", { class: "block" }, el("h3", {}, title), body);
}

init();
