export function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    env[match[1]] = value;
  }
  return env;
}

// Keys and model names come from the extension's own .env file (git-ignored).
export async function getSettings() {
  const response = await fetch(chrome.runtime.getURL(".env")).catch(() => null);
  const env = response?.ok ? parseEnv(await response.text()) : {};
  return {
    envFound: Boolean(response?.ok),
    geminiKey: env.GEMINI_API_KEY ?? "",
    openaiKey: env.OPENAI_API_KEY ?? "",
    geminiModel: env.GEMINI_MODEL || "gemini-2.5-flash",
    openaiModel: env.OPENAI_MODEL || "gpt-5-mini",
  };
}

export function modelConfig(settings, provider) {
  return provider === "gemini"
    ? { apiKey: settings.geminiKey, model: settings.geminiModel }
    : { apiKey: settings.openaiKey, model: settings.openaiModel };
}

export async function getProfile() {
  const { profile } = await chrome.storage.local.get("profile");
  return profile ?? null;
}

export async function saveProfile(profile) {
  await chrome.storage.local.set({ profile });
}

export function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.experiences) || profile.experiences.length === 0) {
    return ['Profile must have a non-empty "experiences" array.'];
  }
  const errors = [];
  const seen = new Set();
  profile.experiences.forEach((e, i) => {
    if (typeof e?.id !== "string" || !e.id.trim()) errors.push(`experiences[${i}] needs a string "id".`);
    else if (seen.has(e.id)) errors.push(`Duplicate experience id "${e.id}".`);
    else seen.add(e.id);
  });
  return errors;
}
