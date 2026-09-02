import type { ApplicationAnswerDTO, ApplicationQuestionDTO } from "./types.js";

export function normalizeApplicationQuestions(
  value: unknown,
): ApplicationQuestionDTO[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: ApplicationQuestionDTO[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const label = (item as { label?: unknown }).label;
    if (typeof label !== "string" || label.length === 0) {
      continue;
    }
    const placeholder = (item as { placeholder?: unknown }).placeholder;
    const required = (item as { required?: unknown }).required;
    const maxLength = (item as { maxLength?: unknown }).maxLength;
    result.push({
      label,
      placeholder: typeof placeholder === "string" ? placeholder : null,
      required: typeof required === "boolean" ? required : false,
      maxLength:
        typeof maxLength === "number" && maxLength > 0 ? maxLength : null,
    });
  }
  return result.slice(0, 30);
}

export function normalizeApplicationAnswers(
  value: unknown,
): ApplicationAnswerDTO[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: ApplicationAnswerDTO[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const label = (item as { label?: unknown }).label;
    const answer = (item as { answer?: unknown }).answer;
    if (typeof label !== "string" || typeof answer !== "string") {
      continue;
    }
    result.push({ label, answer });
  }
  return result;
}
