import type { HostAnswer, Letter, Mechanic } from "./cards";

export function scoreCommander(guess: Letter, answer: Letter): number {
  return guess === answer ? 100 : 0;
}

export function scoreHost(guess: number, answer: HostAnswer): number {
  const low = "value" in answer ? answer.value : answer.low;
  const high = "value" in answer ? answer.value : answer.high;
  if (guess >= low && guess <= high) return 100;

  const ratio = guess < low ? low / guess : guess / high;
  return Math.round(100 * Math.max(0, 1 - Math.log(ratio) / Math.log(3)));
}

export function scoreCentury(guess: number, low: number, high: number): number {
  const distance = Math.max(low - guess, guess - high, 0);
  return Math.round(100 * Math.max(0, 1 - distance / 150));
}

export const missThreshold: Record<Mechanic, number> = { cc: 100, ch: 50, wc: 50 };
