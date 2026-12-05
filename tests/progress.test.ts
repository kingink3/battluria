import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDeck } from "../scripts/content.mjs";
import type { CommanderCard } from "../src/cards";
import { emptySeen } from "../src/deck";
import { loadProgress, newProgress, recordAnswer, saveProgress } from "../src/progress";

const battle = loadDeck(true).cc[0] as CommanderCard;
const draw = { seen: { ...emptySeen(), cc: [battle.id] }, lastBattle: battle.battle_id };

afterEach(() => vi.unstubAllGlobals());

describe("local progress", () => {
  it("unlocks a battle on a miss and adds era marks only on hits", () => {
    const progress = newProgress();
    expect(recordAnswer(progress, battle, 0, draw)).toEqual({ correct: false, unlocked: true });
    expect(progress.unlocked).toEqual([battle.battle_id]);
    expect(progress.marks[battle.century]).toBe(0);
    for (let answer = 0; answer < 10; answer++) recordAnswer(progress, battle, 100, draw);
    expect(progress.marks[battle.century]).toBe(10);
    expect(progress.stats.cc).toEqual({ answered: 11, correct: 10 });
    expect(progress.unlocked).toHaveLength(1);
  });

  it("keeps the game playable when localStorage is inaccessible", () => {
    const deny = () => { throw new Error("Storage denied"); };
    vi.stubGlobal("localStorage", { getItem: deny, setItem: deny });
    const progress = loadProgress();
    recordAnswer(progress, battle, 100, draw);
    expect(() => saveProgress(progress)).not.toThrow();
    expect(progress.stats.cc.correct).toBe(1);
  });

  it("starts with defaults after a corrupt save", () => {
    vi.stubGlobal("localStorage", { getItem: () => "{broken" });
    expect(loadProgress()).toEqual(newProgress());
  });
});
