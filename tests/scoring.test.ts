import { describe, expect, it } from "vitest";
import { missThreshold, scoreCentury, scoreCommander, scoreHost } from "../src/scoring";

describe("Commander’s Call", () => {
  it("awards 70 for the commander's decision and 30 for judging the outcome", () => {
    expect(scoreCommander("B", "B", "no", "no")).toBe(100);
    expect(scoreCommander("B", "B", "yes", "no")).toBe(70);
    expect(scoreCommander("A", "B", "no", "no")).toBe(30);
    expect(scoreCommander("A", "B", "yes", "no")).toBe(0);
  });

  it("misses only when the decision itself is wrong", () => {
    expect(scoreCommander("B", "B", "yes", "no")).toBeGreaterThanOrEqual(missThreshold.cc);
    expect(scoreCommander("A", "B", "no", "no")).toBeLessThan(missThreshold.cc);
  });
});

describe("Count the Host", () => {
  it.each([[100, 100], [110, 91], [150, 63], [200, 37], [50, 37], [300, 0], [301, 0]])(
    "scores a guess of %i against an exact answer of 100 as %i",
    (guess, points) => expect(scoreHost(guess, { value: 100 })).toBe(points),
  );

  it.each([[100, 100], [150, 100], [200, 100], [80, 80], [250, 80], [600, 0]])(
    "scores a guess of %i against a range of 100–200 as %i",
    (guess, points) => expect(scoreHost(guess, { low: 100, high: 200 })).toBe(points),
  );

  it("counts 50 points as a hit", () => {
    const boundary = 100 * Math.sqrt(3);
    expect(scoreHost(boundary, { value: 100 })).toBe(missThreshold.ch);
    expect(scoreHost(176, { value: 100 })).toBeLessThan(missThreshold.ch);
  });
});

describe("Which Century?", () => {
  it.each([[1400, 100], [1420, 100], [1450, 100], [1325, 50], [1525, 50], [1526, 49], [1600, 0], [1900, 0]])(
    "scores a guess of %i against 1400–1450 as %i",
    (guess, points) => expect(scoreCentury(guess, 1400, 1450)).toBe(points),
  );

  it("supports single-year dates", () => {
    expect(scoreCentury(1450, 1450, 1450)).toBe(100);
    expect(scoreCentury(1445, 1450, 1450)).toBe(97);
    expect(missThreshold.wc).toBe(50);
  });
});
