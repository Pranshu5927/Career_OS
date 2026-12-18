export const SENIORITY = ["intern", "junior", "mid", "senior", "lead", "principal", "unknown"];
export const RECOMMENDATIONS = ["apply", "apply_with_tailoring", "stretch", "skip"];

export const FIELDS = [
  "job_title",
  "company",
  "seniority",
  "fit_score",
  "recommendation",
  "required_skills",
  "matched_skills",
  "missing_skills",
  "relevant_experiences",
  "resume_emphasis",
  "red_flags",
  "summary",
];

// Shown to the model in the system prompt.
export const SCHEMA_TEMPLATE = `{
  "job_title": string,
  "company": string or null,
  "seniority": one of ${SENIORITY.map((s) => `"${s}"`).join(" | ")},
  "fit_score": integer from 1 to 10,
  "recommendation": one of ${RECOMMENDATIONS.map((s) => `"${s}"`).join(" | ")},
  "required_skills": string[]   (skills the JD asks for),
  "matched_skills": [{ "skill": string, "evidence_ids": string[] (at least one profile experience id) }],
  "missing_skills": string[],
  "relevant_experiences": [{ "experience_id": string (a profile experience id), "reason": string }],
  "resume_emphasis": string[]   (what to highlight in a tailored resume),
  "red_flags": string[]         (concerns about the role or the fit; may be empty),
  "summary": string             (2-3 sentences)
}`;

const isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");

// Returns a list of human-readable errors; empty list means valid.
// validIds: Set of experience ids from the career profile, used to reject invented evidence.
export function validateAnalysis(obj, validIds) {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return ["The top-level value must be a JSON object."];
  }

  const errors = [];
  for (const key of Object.keys(obj)) {
    if (!FIELDS.includes(key)) errors.push(`Unexpected field "${key}".`);
  }
  for (const key of FIELDS) {
    if (!(key in obj)) errors.push(`Missing required field "${key}".`);
  }

  if ("job_title" in obj && !isNonEmptyString(obj.job_title)) errors.push(`"job_title" must be a non-empty string.`);
  if ("company" in obj && obj.company !== null && typeof obj.company !== "string") errors.push(`"company" must be a string or null.`);
  if ("seniority" in obj && !SENIORITY.includes(obj.seniority)) errors.push(`"seniority" must be one of: ${SENIORITY.join(", ")}.`);
  if ("fit_score" in obj && !(Number.isInteger(obj.fit_score) && obj.fit_score >= 1 && obj.fit_score <= 10)) {
    errors.push(`"fit_score" must be an integer from 1 to 10 (got ${JSON.stringify(obj.fit_score)}).`);
  }
  if ("recommendation" in obj && !RECOMMENDATIONS.includes(obj.recommendation)) {
    errors.push(`"recommendation" must be one of: ${RECOMMENDATIONS.join(", ")}.`);
  }
  for (const key of ["required_skills", "missing_skills", "resume_emphasis", "red_flags"]) {
    if (key in obj && !isStringArray(obj[key])) errors.push(`"${key}" must be an array of strings.`);
  }
  if ("summary" in obj && !isNonEmptyString(obj.summary)) errors.push(`"summary" must be a non-empty string.`);

  const checkId = (id, where) => {
    if (!validIds.has(id)) errors.push(`${where} cites experience id "${id}", which is not in the career profile.`);
  };

  if ("matched_skills" in obj) {
    if (!Array.isArray(obj.matched_skills)) {
      errors.push(`"matched_skills" must be an array.`);
    } else {
      obj.matched_skills.forEach((m, i) => {
        const where = `matched_skills[${i}]`;
        if (!m || typeof m !== "object") return errors.push(`${where} must be an object.`);
        if (!isNonEmptyString(m.skill)) errors.push(`${where}.skill must be a non-empty string.`);
        if (!isStringArray(m.evidence_ids) || m.evidence_ids.length === 0) {
          errors.push(`${where}.evidence_ids must be a non-empty array of experience ids.`);
        } else {
          m.evidence_ids.forEach((id) => checkId(id, where));
        }
      });
    }
  }

  if ("relevant_experiences" in obj) {
    if (!Array.isArray(obj.relevant_experiences)) {
      errors.push(`"relevant_experiences" must be an array.`);
    } else {
      obj.relevant_experiences.forEach((r, i) => {
        const where = `relevant_experiences[${i}]`;
        if (!r || typeof r !== "object") return errors.push(`${where} must be an object.`);
        if (!isNonEmptyString(r.experience_id)) errors.push(`${where}.experience_id must be a non-empty string.`);
        else checkId(r.experience_id, where);
        if (!isNonEmptyString(r.reason)) errors.push(`${where}.reason must be a non-empty string.`);
      });
    }
  }

  if (Array.isArray(obj.matched_skills) && isStringArray(obj.missing_skills)) {
    const matched = new Set(obj.matched_skills.map((m) => String(m?.skill ?? "").trim().toLowerCase()));
    for (const skill of obj.missing_skills) {
      if (matched.has(skill.trim().toLowerCase())) errors.push(`"${skill}" appears in both matched_skills and missing_skills.`);
    }
  }

  return errors;
}
