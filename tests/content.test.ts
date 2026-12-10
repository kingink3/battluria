import { describe, expect, it } from "vitest";
import { loadDeck, numbersIn, readDeck, validateDeck } from "../scripts/content.mjs";

describe("card validation", () => {
  it("accepts the seed and draft placeholders", () => {
    expect(validateDeck(readDeck())).toEqual([]);
  });

  it("rejects a deliberately broken card and a duplicate ID", () => {
    const deck = readDeck();
    const first = deck.ch[0];
    deck.ch.push({ ...first });
    deck.ch.push({ ...first, id: first.id + "-low", value: 5 });
    deck.wc[0].licence = "All rights reserved";
    const message = validateDeck(deck).join("\n");
    expect(message).toContain("duplicate card ID");
    expect(message).toContain("/value must be >= 10");
    expect(message).toContain("/licence");
  });

  it("rejects a Count the Host answer already given away by its Commander's Call", () => {
    const deck = readDeck();
    const fact = deck.ch.find(card => card.battle_id !== null && "value" in card);
    const battle = deck.cc.find(card => card.battle_id === fact.battle_id);
    battle.outcome += " Some " + fact.value.toLocaleString("en") + " took part.";
    expect(validateDeck(deck).join("\n")).toContain("answer " + fact.value + " already appears in " + battle.id);
  });

  it("reads numbers written as digits or words", () => {
    expect([...numbersIn("some seven hundred carts, 12,500 men, twenty-one, a thousand elephants, 70-80 ships")])
      .toEqual(expect.arrayContaining([700, 12500, 21, 1000, 70, 80]));
  });

  it("rejects a museum date range wider than 50 years", () => {
    const deck = readDeck();
    deck.wc[0].year_high = deck.wc[0].year_low + 60;
    expect(validateDeck(deck).join("\n")).toContain("wider than 50 years");
  });

  it("rejects a draft in the production deck and compiles only checked cards", () => {
    expect(validateDeck(readDeck(), { production: true }).join("\n")).toContain("draft in the production deck");
    expect(Object.values(loadDeck(false)).flat().every(card => card.status === "checked")).toBe(true);
    expect(Object.values(loadDeck(true)).flat().length).toBeGreaterThan(Object.values(loadDeck(false)).flat().length);
    expect(loadDeck(true).wc.some(card => card.placeholder)).toBe(false);
  });
});
