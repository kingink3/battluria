import { centuries, mechanics, type Card, type Century, type Mechanic } from "./cards";
import { emptySeen, type DrawState } from "./deck";
import { missThreshold } from "./scoring";

const storageKey = "battluria.v1";
const schemaVersion = 1;
type Accuracy = { answered: number; correct: number };

export interface Progress extends DrawState {
  schemaVersion: 1;
  bestRun: number;
  bestSurvival: number;
  stats: Record<Mechanic, Accuracy>;
  marks: Record<Century, number>;
  unlocked: string[];
  estimated: string[];
}

function blankMarks(): Record<Century, number> {
  return { 12: 0, 13: 0, 14: 0, 15: 0, 16: 0, 17: 0, 18: 0, 19: 0 };
}

export function newProgress(): Progress {
  return {
    schemaVersion,
    bestRun: 0,
    bestSurvival: 0,
    stats: { cc: { answered: 0, correct: 0 }, ch: { answered: 0, correct: 0 }, wc: { answered: 0, correct: 0 } },
    marks: blankMarks(),
    unlocked: [],
    estimated: [],
    seen: emptySeen(),
    lastBattle: null,
  };
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter(item => typeof item === "string"))] : [];
}

export function loadProgress(): Progress {
  const progress = newProgress();
  try {
    const saved = record(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
    if (saved.schemaVersion !== schemaVersion) return progress;

    progress.bestRun = Math.min(1000, count(saved.bestRun));
    progress.bestSurvival = count(saved.bestSurvival);
    progress.unlocked = strings(saved.unlocked);
    progress.estimated = strings(saved.estimated);
    progress.lastBattle = typeof saved.lastBattle === "string" ? saved.lastBattle : null;
    for (const century of centuries) progress.marks[century] = count(record(saved.marks)[century]);
    for (const mechanic of mechanics) {
      const stat = record(record(saved.stats)[mechanic]);
      const answered = count(stat.answered);
      progress.stats[mechanic] = { answered, correct: Math.min(answered, count(stat.correct)) };
      progress.seen[mechanic] = strings(record(saved.seen)[mechanic]);
    }
  } catch {
    return progress;
  }
  return progress;
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    // The current session can continue with its in-memory progress.
  }
}

export function recordAnswer(progress: Progress, card: Card, points: number, draw: DrawState) {
  const correct = points >= missThreshold[card.mechanic];
  const stats = progress.stats[card.mechanic];
  stats.answered++;
  if (correct) {
    stats.correct++;
    progress.marks[card.century]++;
  }

  const unlocked = card.mechanic === "cc" && !progress.unlocked.includes(card.battle_id);
  if (unlocked) progress.unlocked.push(card.battle_id);
  if (card.mechanic === "ch" && !progress.estimated.includes(card.id)) progress.estimated.push(card.id);
  progress.seen = draw.seen;
  progress.lastBattle = draw.lastBattle;
  return { correct, unlocked };
}
