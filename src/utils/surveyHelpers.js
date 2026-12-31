/**
 * Pure JS helpers for Ansible Semaphore template survey variables (`survey_vars`).
 */

const VALID_TYPES = ['string', 'integer', 'secret', 'enum'];

export function normalizeSurveyVars(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.name === 'string' && item.name.trim())
    .map((item) => {
      const rawType = String(item.type || 'string').trim().toLowerCase();
      const type = VALID_TYPES.includes(rawType) ? rawType : 'string';
      const values = Array.isArray(item.values)
        ? item.values
            .filter((v) => v && v.value !== undefined)
            .map((v) => ({
              name: String(v.name || v.value).trim(),
              value: String(v.value),
            }))
        : [];
      return {
        name: item.name.trim(),
        title: String(item.title || item.name).trim(),
        description: String(item.description || '').trim(),
        type,
        required: Boolean(item.required),
        values,
      };
    });
}

export function buildInitialSurveyValues(surveyVars) {
  const map = {};
  for (const field of normalizeSurveyVars(surveyVars)) {
    map[field.name] = '';
  }
  return map;
}

export function validateSurveyValues(surveyVars, values = {}) {
  const fields = normalizeSurveyVars(surveyVars);
  const missingNames = [];
  const invalidIntNames = [];

  for (const field of fields) {
    const rawVal = values[field.name];
    const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();

    if (field.required && !strVal) {
      missingNames.push(field.title || field.name);
      continue;
    }

    if (strVal && field.type === 'integer') {
      if (!/^-?\d+$/.test(strVal)) {
        invalidIntNames.push(field.title || field.name);
      }
    }
  }

  return {
    valid: missingNames.length === 0 && invalidIntNames.length === 0,
    missingNames,
    invalidIntNames,
  };
}

export function serializeSurveyEnvironment(surveyVars, values = {}) {
  const fields = normalizeSurveyVars(surveyVars);
  const environmentObject = {};

  for (const field of fields) {
    const rawVal = values[field.name];
    if (rawVal === undefined || rawVal === null) continue;
    const strVal = field.type === 'secret' ? String(rawVal) : String(rawVal).trim();
    if (!strVal) continue;

    if (field.type === 'integer' && /^-?\d+$/.test(strVal)) {
      environmentObject[field.name] = Number(strVal);
    } else {
      environmentObject[field.name] = strVal;
    }
  }

  const hasValues = Object.keys(environmentObject).length > 0;
  return {
    hasValues,
    environmentObject,
    environmentJson: hasValues ? JSON.stringify(environmentObject) : '',
  };
}
