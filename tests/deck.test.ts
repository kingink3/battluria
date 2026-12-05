import { describe, expect, it } from "vitest";
import { loadDeck } from "../scripts/content.mjs";
import type { Card } from "../src/cards";
import { drawSurvival, emptySeen, groupCards, planRun, survivalDifficulty } from "../src/deck";

const cards = Object.values(loadDeck(true)).flat() as Card[];
const deck = groupCards(cards);
const original = { seen: emptySeen(), lastBattle: null };

describe("card selection", () => {
  it("deals a ten-card Run with the specified mix and skips consecutive battles", () => {
    const draws = planRun(deck, original, () => 0.2)!;
    expect(draws).toHaveLength(10);
    expect(draws.filter(draw => draw.card.mechanic === "cc")).toHaveLength(4);
    expect(draws.filter(draw => draw.card.mechanic === "ch")).toHaveLength(3);
    expect(draws.filter(draw => draw.card.mechanic === "wc")).toHaveLength(3);
    expect(new Set(draws.map(draw => draw.card.id)).size).toBe(10);
    for (const [index, draw] of draws.entries()) {
      if (draw.card.battle_id !== null) expect(draw.card.battle_id).not.toBe(draws[index - 1]?.card.battle_id);
    }
  });

  it("uses only unseen eligible cards and refills their mechanic after exhaustion", () => {
    const onlyCentury = groupCards(deck.wc);
    const seen = { ...emptySeen(), wc: [deck.wc[0].id, deck.wc[1].id] };
    const first = drawSurvival(onlyCentury, { ...original, seen }, 1, () => 0)!;
    expect(first.card.id).toBe(deck.wc[2].id);
    const refill = drawSurvival(onlyCentury, first.state, 2, () => 0)!;
    expect(refill.card.id).toBe(deck.wc[0].id);
    expect(refill.state.seen.wc).toEqual([deck.wc[0].id]);
  });

  it("does not refill a pool while a blocked battle is still unseen", () => {
    const secondTrafalgar = deck.ch[1];
    const onlyHost = groupCards(deck.ch.slice(0, 2));
    const blocked = {
      seen: { ...emptySeen(), ch: [deck.ch[0].id] },
      lastBattle: secondTrafalgar.battle_id,
    };
    expect(drawSurvival(onlyHost, blocked, 1)).toBeUndefined();
  });

  it.each([[1, 1], [10, 1], [11, 2], [25, 2], [26, 3]])(
    "uses difficulty %i as the position and %i as the cap",
    (position, difficulty) => expect(survivalDifficulty(position)).toBe(difficulty),
  );
});
