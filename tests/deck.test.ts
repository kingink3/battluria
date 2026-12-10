import { describe, expect, it } from "vitest";
import { loadDeck } from "../scripts/content.mjs";
import type { Card } from "../src/cards";
import { drawSurvival, emptyDrawState, emptySeen, groupCards, isOpen, planRun, survivalDifficulty } from "../src/deck";

const cards = Object.values(loadDeck(true)).flat() as Card[];
const deck = groupCards(cards);
const original = emptyDrawState();
function seeded(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

describe("card selection", () => {
  it("deals a ten-card Run with the specified mix and skips consecutive battles", () => {
    const draws = planRun(deck, original, seeded(7))!;
    expect(draws).toHaveLength(10);
    expect(draws.filter(draw => draw.card.mechanic === "cc")).toHaveLength(4);
    expect(draws.filter(draw => draw.card.mechanic === "ch")).toHaveLength(3);
    expect(draws.filter(draw => draw.card.mechanic === "wc")).toHaveLength(3);
    expect(new Set(draws.map(draw => draw.card.id)).size).toBe(10);
    for (const [index, draw] of draws.entries()) {
      if (draw.card.battle_id !== null) expect(draw.card.battle_id).not.toBe(draws[index - 1]?.card.battle_id);
    }
  });

  it("deals a battle's Count the Host card only after its Commander's Call", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const draws = planRun(deck, original, seeded(seed))!;
      expect(draws).toHaveLength(10);
      for (const [index, draw] of draws.entries()) {
        if (draw.card.mechanic !== "ch" || draw.card.battle_id === null) continue;
        const earlier = draws.slice(0, index).map(previous => previous.card);
        expect(earlier.some(card => card.mechanic === "cc" && card.battle_id === draw.card.battle_id)).toBe(true);
      }
    }
  });

  it("keeps Count the Host cards of unplayed battles out of Last Stand", () => {
    const fact = deck.ch.find(card => card.battle_id !== null)!;
    expect(isOpen(fact, original)).toBe(false);
    expect(isOpen(fact, { ...original, unlocked: [fact.battle_id!] })).toBe(true);
    const onlyHost = groupCards(deck.ch);
    expect(drawSurvival(onlyHost, original, 1)).toBeUndefined();
  });

  it("uses only unseen eligible cards and refills their mechanic after exhaustion", () => {
    // Three easy cards: the first rounds only draw difficulty 1, and one difficulty keeps the order fixed.
    const pool = deck.wc.filter(card => card.difficulty === 1).slice(0, 3);
    const onlyCentury = groupCards(pool);
    const seen = { ...emptySeen(), wc: [pool[0].id, pool[1].id] };
    const first = drawSurvival(onlyCentury, { ...original, seen }, 1, () => 0)!;
    expect(first.card.id).toBe(pool[2].id);
    const refill = drawSurvival(onlyCentury, first.state, 2, () => 0)!;
    expect(refill.card.id).toBe(pool[0].id);
    expect(refill.state.seen.wc).toEqual([pool[0].id]);
  });

  it("does not refill a pool while a blocked battle is still unseen", () => {
    const secondTrafalgar = deck.ch[1];
    const onlyHost = groupCards(deck.ch.slice(0, 2));
    const blocked = {
      seen: { ...emptySeen(), ch: [deck.ch[0].id] },
      lastBattle: secondTrafalgar.battle_id,
      unlocked: [secondTrafalgar.battle_id!],
    };
    expect(drawSurvival(onlyHost, blocked, 1)).toBeUndefined();
  });

  it.each([[1, 1], [10, 1], [11, 2], [25, 2], [26, 3]])(
    "uses difficulty %i as the position and %i as the cap",
    (position, difficulty) => expect(survivalDifficulty(position)).toBe(difficulty),
  );
});
