import { SCHEMA_TEMPLATE } from "./schema.js";

export function buildSystemPrompt() {
  return `You are a careful career analyst. You compare a job description (JD) against a candidate's career profile.

Rules:
- Use ONLY facts present in the career profile. Never invent experience, skills, employers or metrics.
- Cite profile experiences only by their exact "id" values. Every id you cite must exist in the profile.
- A skill counts as matched only if at least one cited experience demonstrates it. Otherwise list it under missing_skills.
- A skill must not appear in both matched_skills and missing_skills.
- fit_score is an integer from 1 (poor fit) to 10 (excellent fit).
- Reply with a single JSON object and nothing else: no markdown, no code fences, no commentary.

The JSON object must have exactly these fields:
${SCHEMA_TEMPLATE}`;
}

export function buildUserPrompt(jd, profile) {
  return `CAREER PROFILE (JSON):
${JSON.stringify(profile, null, 2)}

JOB DESCRIPTION:
${jd}

Return the JSON analysis.`;
}

export function buildRetryPrompt(errors) {
  return `Your previous reply failed validation:
- ${errors.join("\n- ")}

Return a corrected JSON object that fixes every error above. Reply with the JSON object only.`;
}
