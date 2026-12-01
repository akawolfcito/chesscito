export type FocusAggregate = {
  lastCompletedDate: string;
  streak: number;
  totalCompleted: number;
};

export type FocusHistory = {
  focusDays: string[];
  legacyFocus?: FocusAggregate;
};

const DAY_MS = 86_400_000;
const EPOCH_DAY = "0001-01-01";
const MAX_FOCUS_STREAK = 36_600;

export function isUtcFocusDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < EPOCH_DAY) {
    return false;
  }
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseFocusAggregate(value: unknown): FocusAggregate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const { lastCompletedDate, streak, totalCompleted } = input;
  const isCount = (count: unknown): count is number => (
    typeof count === "number" && Number.isSafeInteger(count) && count > 0
  );
  if (!isUtcFocusDate(lastCompletedDate) || !isCount(streak) ||
    !isCount(totalCompleted) || streak > totalCompleted || streak > MAX_FOCUS_STREAK) return null;

  const elapsed = Date.parse(lastCompletedDate) - Date.parse(EPOCH_DAY);
  if (totalCompleted > Math.floor(elapsed / DAY_MS) + 1) return null;
  return { lastCompletedDate, streak, totalCompleted };
}

function previousDay(date: string): string {
  return new Date(Date.parse(date) - DAY_MS).toISOString().slice(0, 10);
}

/** A previous streak establishes only consecutive dates ending on the saved day. */
export function inferConsecutiveFocusDays({ lastCompletedDate, streak }: FocusAggregate): string[] {
  const dates = [lastCompletedDate];
  while (dates.length < streak) dates.push(previousDay(dates[dates.length - 1]));
  return dates.reverse();
}

export function readFocusHistory(record: Record<string, unknown>): FocusHistory {
  if (Array.isArray(record.focusDays)) {
    const legacyFocus = parseFocusAggregate(record.legacyFocus);
    return {
      focusDays: [...new Set(record.focusDays.filter(isUtcFocusDate))].sort(),
      ...(legacyFocus ? { legacyFocus } : {}),
    };
  }

  const aggregate = parseFocusAggregate(record);
  if (!aggregate) return { focusDays: [] };
  return {
    focusDays: inferConsecutiveFocusDays(aggregate),
    ...(aggregate.totalCompleted > aggregate.streak ? { legacyFocus: aggregate } : {}),
  };
}

export function restoreFocusHistory(focusDays: string[], legacyFocus: FocusAggregate | null) {
  const known = new Set(focusDays);
  if (legacyFocus) {
    for (const date of inferConsecutiveFocusDays(legacyFocus)) known.add(date);
  }
  const sorted = [...known].sort();
  const lastCompletedDate = sorted[sorted.length - 1] ?? null;
  let streak = 0;
  for (let date = lastCompletedDate; date && known.has(date); date = previousDay(date)) streak++;
  const totalCompleted = legacyFocus
    ? legacyFocus.totalCompleted + sorted.filter((date) => date > legacyFocus.lastCompletedDate).length
    : sorted.length;

  return {
    lastCompletedDate,
    streak,
    totalCompleted,
    focusDays: sorted,
    ...(legacyFocus ? { legacyFocus } : {}),
  };
}
