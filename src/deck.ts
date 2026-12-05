import { mechanics, type Card, type Mechanic } from "./cards";

export type Deck = Record<Mechanic, Card[]>;
export type Seen = Record<Mechanic, string[]>;
export type DrawState = { seen: Seen; lastBattle: string | null };
export type Draw = { card: Card; state: DrawState };
const runCounts: Record<Mechanic, number> = { cc: 4, ch: 3, wc: 3 };

export function emptySeen(): Seen {
  return { cc: [], ch: [], wc: [] };
}

export function groupCards(cards: readonly Card[]): Deck {
  return {
    cc: cards.filter(card => card.mechanic === "cc"),
    ch: cards.filter(card => card.mechanic === "ch"),
    wc: cards.filter(card => card.mechanic === "wc"),
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function availableDraws(deck: Deck, state: DrawState, mechanic: Mechanic, maxDifficulty: number): Draw[] {
  const pool = deck[mechanic].filter(card => card.difficulty <= maxDifficulty);
  const seen = new Set(state.seen[mechanic]);
  const unseen = pool.filter(card => !seen.has(card.id));

  // Refill only the eligible cards of this mechanic. Keep history for gated cards.
  const candidates = unseen.length ? unseen : pool;
  const eligibleIds = new Set(pool.map(card => card.id));
  const retained = unseen.length ? state.seen[mechanic] : state.seen[mechanic].filter(id => !eligibleIds.has(id));

  return candidates.filter(card => card.battle_id === null || card.battle_id !== state.lastBattle).map(card => ({
    card,
    state: {
      seen: { ...state.seen, [mechanic]: [...retained, card.id] },
      lastBattle: card.battle_id,
    },
  }));
}

export function survivalDifficulty(position: number): number {
  if (position <= 10) return 1;
  if (position <= 25) return 2;
  return 3;
}

export function drawSurvival(deck: Deck, state: DrawState, position: number, random = Math.random): Draw | undefined {
  const difficulty = survivalDifficulty(position);
  for (const mechanic of shuffled(mechanics, random)) {
    const choices = availableDraws(deck, state, mechanic, difficulty);
    if (choices.length) return choices[Math.floor(random() * choices.length)];
  }
}

export function planRun(deck: Deck, state: DrawState, random = Math.random): Draw[] | undefined {
  if (mechanics.some(mechanic => deck[mechanic].length === 0)) return;

  // Plan ahead so a conflicting final battle cannot strand an otherwise valid run.
  function complete(current: DrawState, remaining: Record<Mechanic, number>): Draw[] | undefined {
    if (mechanics.every(mechanic => remaining[mechanic] === 0)) return [];

    for (const mechanic of shuffled(mechanics, random)) {
      if (remaining[mechanic] === 0) continue;
      const nextRemaining = { ...remaining, [mechanic]: remaining[mechanic] - 1 };
      const interchangeable = new Set<string | null>();
      for (const draw of shuffled(availableDraws(deck, current, mechanic, 3), random)) {
        const battle = draw.card.battle_id;
        if (interchangeable.has(battle)) continue;
        interchangeable.add(battle);
        const tail = complete(draw.state, nextRemaining);
        if (tail) return [draw, ...tail];
      }
    }
  }

  return complete(state, runCounts);
}
