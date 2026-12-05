import { describe, expect, it } from "vitest";
import { loadDeck, readDeck, validateDeck } from "../scripts/content.mjs";

describe("card validation", () => {
  it("accepts the seed and draft placeholders", () => {
    expect(validateDeck(readDeck())).toEqual([]);
  });

  it("rejects a deliberately broken card and a duplicate ID", () => {
    const deck = readDeck();
    const first = deck.ch[0];
    deck.ch.push({ ...first, value: first.max + 1 });
    deck.wc[0].licence = "All rights reserved";
    const message = validateDeck(deck).join("\n");
    expect(message).toContain("duplicate card ID");
    expect(message).toContain("min ≤ answer low ≤ answer high ≤ max");
    expect(message).toContain("/licence");
  });

  it("rejects a draft in the production deck and compiles only checked cards", () => {
    expect(validateDeck(readDeck(), { production: true }).join("\n")).toContain("draft in the production deck");
    expect(Object.values(loadDeck(false)).flat().every(card => card.status === "checked")).toBe(true);
    expect(loadDeck(true).wc.some(card => card.placeholder)).toBe(true);
  });
});
