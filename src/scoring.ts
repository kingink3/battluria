import type { HostAnswer, Letter, Mechanic, YesNo } from "./cards";

/** Commander's Call: 70 for the commander's actual decision, 30 for judging whether it worked. */
export const commanderPoints = { decision: 70, hindsight: 30 } as const;

export function scoreCommander(guess: Letter, answer: Letter, hindsightGuess: YesNo, hindsightAnswer: YesNo): number {
  return (guess === answer ? commanderPoints.decision : 0)
    + (hindsightGuess === hindsightAnswer ? commanderPoints.hindsight : 0);
}

/** Count the Host answers all sit on one logarithmic scale, so the scale ends never hint at the answer. */
export const hostScale = { min: 1, max: 1_000_000 } as const;

export function scoreHost(guess: number, answer: HostAnswer): number {
  const low = "value" in answer ? answer.value : answer.low;
  const high = "value" in answer ? answer.value : answer.high;
  if (guess >= low && guess <= high) return 100;

  const ratio = guess < low ? low / guess : guess / high;
  return Math.round(100 * Math.max(0, 1 - Math.log(ratio) / Math.log(3)));
}

export const centuryScale = { min: 1100, max: 1900, step: 5 } as const;

export function scoreCentury(guess: number, low: number, high: number): number {
  const distance = Math.max(low - guess, guess - high, 0);
  return Math.round(100 * Math.max(0, 1 - distance / 150));
}

/** A card scoring below 50 is a miss in every mechanic (Commander's Call: the decision itself was wrong). */
export const missThreshold: Record<Mechanic, number> = { cc: 50, ch: 50, wc: 50 };
