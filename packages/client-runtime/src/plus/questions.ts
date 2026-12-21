import {
  normalizeSelectedOptionValues,
  resolvePendingUserInputAnswer,
  setPendingUserInputCustomAnswer,
  type PendingUserInputAnswer,
  type PendingUserInputDraftAnswer,
  type PendingUserInputQuestion,
} from "../state/pendingUserInput.ts";

function resolveOptionValue(question: PendingUserInputQuestion, value: string): string | null {
  if (question.options.some((option) => option.value === value)) {
    return value;
  }
  const label = value.trim();
  return label.length > 0 &&
    question.options.some((option) => option.value === undefined && option.label.trim() === label)
    ? label
    : null;
}

export function isMobileUserInputOptionSelected(
  question: PendingUserInputQuestion,
  draft: PendingUserInputDraftAnswer | undefined,
  optionValue: string,
): boolean {
  const resolved = resolveOptionValue(question, optionValue);
  return (
    resolved !== null &&
    normalizeSelectedOptionValues(question, draft?.selectedOptionValues).includes(resolved)
  );
}

/**
 * Toggles an option while keeping any typed supplementary note intact.
 * Tapping the active single-select option again deselects it.
 */
export function toggleMobileUserInputOptionSelection(
  question: PendingUserInputQuestion,
  draft: PendingUserInputDraftAnswer | undefined,
  optionValue: string,
): PendingUserInputDraftAnswer {
  const resolved = resolveOptionValue(question, optionValue);
  if (resolved === null) {
    return draft ?? {};
  }

  const preservedCustom =
    question.allowCustomAnswer === false || question.initialAnswer !== undefined
      ? ""
      : (draft?.customAnswer ?? "");
  const currentSelected = normalizeSelectedOptionValues(question, draft?.selectedOptionValues);

  if (question.multiSelect) {
    const nextSelected = currentSelected.includes(resolved)
      ? currentSelected.filter((entry) => entry !== resolved)
      : [...currentSelected, resolved];
    return {
      customAnswer: preservedCustom,
      ...(nextSelected.length > 0 ? { selectedOptionValues: nextSelected } : {}),
    };
  }

  const nextSelected = currentSelected[0] === resolved ? [] : [resolved];
  return {
    customAnswer: preservedCustom,
    ...(nextSelected.length > 0 ? { selectedOptionValues: nextSelected } : {}),
  };
}

/**
 * Updates custom/supplementary text while keeping selected option(s) intact.
 */
export function setMobileUserInputCustomAnswer(
  question: PendingUserInputQuestion,
  draft: PendingUserInputDraftAnswer | undefined,
  customAnswer: string,
): PendingUserInputDraftAnswer {
  if (question.allowCustomAnswer === false) {
    return draft ?? {};
  }
  if (question.initialAnswer !== undefined) {
    return setPendingUserInputCustomAnswer(question, draft, customAnswer);
  }
  const selectedOptionValues = normalizeSelectedOptionValues(question, draft?.selectedOptionValues);
  return {
    customAnswer,
    ...(selectedOptionValues.length > 0 ? { selectedOptionValues } : {}),
  };
}

export function resolveMobileUserInputAnswer(
  question: PendingUserInputQuestion,
  draft: PendingUserInputDraftAnswer | undefined,
): PendingUserInputAnswer | null {
  if (draft?.attachmentsBlocked) return null;
  if (question.allowCustomAnswer === false || question.initialAnswer !== undefined) {
    return resolvePendingUserInputAnswer(question, draft);
  }

  const selected = normalizeSelectedOptionValues(question, draft?.selectedOptionValues);
  const trimmedCustom = typeof draft?.customAnswer === "string" ? draft.customAnswer.trim() : "";

  if (selected.length > 0 && trimmedCustom.length > 0) {
    if (question.multiSelect) {
      if (selected.length < (question.minSelections ?? 1)) {
        return null;
      }
      const head = selected.slice(0, -1);
      const last = selected[selected.length - 1]!;
      return [...head, `${last}\n\n${trimmedCustom}`];
    }
    return `${selected[0]}\n\n${trimmedCustom}`;
  }

  return resolvePendingUserInputAnswer(question, draft);
}

export function buildMobileUserInputAnswers(
  questions: ReadonlyArray<PendingUserInputQuestion>,
  draftAnswers: Record<string, PendingUserInputDraftAnswer>,
): Record<string, PendingUserInputAnswer> | null {
  const entries: Array<[string, PendingUserInputAnswer]> = [];
  for (const question of questions) {
    const answer = resolveMobileUserInputAnswer(question, draftAnswers[question.id]);
    if (answer === null) {
      const draft = draftAnswers[question.id];
      if (
        question.required === false &&
        !draft?.attachmentsBlocked &&
        !draft?.selectedOptionValues?.length &&
        !draft?.customAnswer?.trim()
      )
        continue;
      return null;
    }
    entries.push([question.id, answer]);
  }
  return Object.fromEntries(entries);
}

export function countAnsweredMobileQuestions(
  questions: ReadonlyArray<PendingUserInputQuestion>,
  draftAnswers: Record<string, PendingUserInputDraftAnswer>,
): number {
  let count = 0;
  for (const question of questions) {
    const draft = draftAnswers[question.id];
    const answer = resolveMobileUserInputAnswer(question, draft);
    if (answer !== null && (answer.length > 0 || (draft?.attachmentCount ?? 0) > 0)) {
      count += 1;
    }
  }
  return count;
}
