import { readFocusHistory, restoreFocusHistory } from "@/lib/daily/focus-history";
import { ANDROID_IDENTITY_KEY } from "@/android/progress-store";

function record(text: string | null): Record<string, unknown> {
  try {
    const parsed = JSON.parse(text ?? "null");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function scores(value: unknown, max: number) {
  return Object.fromEntries(Object.entries(value && typeof value === "object" && !Array.isArray(value) ? value : {})
    .filter(([id, score]) => /^[a-z0-9_-]{1,100}$/i.test(id) && id !== "__proto__" &&
      typeof score === "number" && Number.isInteger(score) && score > 0 && score <= max)) as Record<string, number>;
}

function best(a: Record<string, number>, b: Record<string, number>) {
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((key) =>
    [key, Math.max(Object.prototype.hasOwnProperty.call(a, key) ? a[key] : 0, Object.prototype.hasOwnProperty.call(b, key) ? b[key] : 0)]));
}

export function mergeLearningRecord(key: string, current: string | null, incoming: string | null): string | null {
  if (key === ANDROID_IDENTITY_KEY && current && incoming) {
    return JSON.stringify({ ...record(incoming), id: record(current).id });
  }
  if (key.startsWith("bonus:") || key.includes(":android:bonus:")) {
    return current === "1" || incoming === "1" ? "1" : null;
  }
  if (incoming === null) return current;
  const a = record(current);
  const b = record(incoming);
  if (key.includes(":progress:")) {
    const piece = key.split(":").at(-1);
    const id = b.currentId ?? a.currentId;
    return JSON.stringify({ piece, currentId: typeof id === "string" ? id : null, stars: best(scores(a.stars, 3), scores(b.stars, 3)) });
  }
  if (key.endsWith(":daily-progress")) {
    const previous = readFocusHistory(a);
    const next = readFocusHistory(b);
    const legacy = [previous.legacyFocus, next.legacyFocus].filter((v) => v !== undefined)
      .sort((l, r) => r.totalCompleted - l.totalCompleted || l.lastCompletedDate.localeCompare(r.lastCompletedDate))[0] ?? null;
    return JSON.stringify(restoreFocusHistory([...previous.focusDays, ...next.focusDays], legacy));
  }
  if (key.includes(":labyrinth-best:") || key === "chesscito:mini-arena-best") {
    return JSON.stringify(best(scores(a, 10_000), scores(b, 10_000)));
  }
  if (key.endsWith(":milestones")) {
    return JSON.stringify({
      ...a,
      ...b,
      restoredFirstGreatSession: a.restoredFirstGreatSession === true || b.restoredFirstGreatSession === true,
      events: { ...record(JSON.stringify(a.events)), ...record(JSON.stringify(b.events)) },
    });
  }
  return incoming;
}
