import { mechanics, type Card, type Mechanic } from "./cards";

export type Deck = Record<Mechanic, Card[]>;
export type Seen = Record<Mechanic, string[]>;
/** `unlocked` lists battles whose Commander's Call has been played; a battle's Count the Host cards wait for it. */
export type DrawState = { seen: Seen; lastBattle: string | null; unlocked: string[] };
export type Draw = { card: Card; state: DrawState };
const runCounts: Record<Mechanic, number> = { cc: 4, ch: 3, wc: 3 };
/** Last Stand draws Commander's Call less often: a wrong call there is a sure miss. */
const survivalWeights: Record<Mechanic, number> = { cc: 1, ch: 2, wc: 2 };
const attempts = 200;

export function emptySeen(): Seen {
  return { cc: [], ch: [], wc: [] };
}

export function emptyDrawState(): DrawState {
  return { seen: emptySeen(), lastBattle: null, unlocked: [] };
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

function weightedPick<T>(items: readonly T[], weight: (item: T) => number, random: () => number): T | undefined {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let target = random() * total;
  for (const item of items) {
    target -= weight(item);
    if (target < 0) return item;
  }
  return items[items.length - 1];
}

/** A Count the Host card about a battle is hidden until that battle's Commander's Call has been played. */
export function isOpen(card: Card, state: DrawState): boolean {
  return card.mechanic !== "ch" || card.battle_id === null || state.unlocked.includes(card.battle_id);
}

export function availableDraws(
  deck: Deck, state: DrawState, mechanic: Mechanic, maxDifficulty: number, allowRefill = true,
): Draw[] {
  const pool = deck[mechanic].filter(card => card.difficulty <= maxDifficulty && isOpen(card, state));
  const seen = new Set(state.seen[mechanic]);
  const unseen = pool.filter(card => !seen.has(card.id));
  if (!unseen.length && !allowRefill) return [];

  // Refill only the eligible cards of this mechanic. Keep history for gated cards.
  const candidates = unseen.length ? unseen : pool;
  const eligibleIds = new Set(pool.map(card => card.id));
  const retained = unseen.length ? state.seen[mechanic] : state.seen[mechanic].filter(id => !eligibleIds.has(id));

  return candidates.filter(card => card.battle_id === null || card.battle_id !== state.lastBattle).map(card => ({
    card,
    state: {
      seen: { ...state.seen, [mechanic]: [...retained, card.id] },
      lastBattle: card.battle_id,
      unlocked: card.mechanic === "cc" && !state.unlocked.includes(card.battle_id)
        ? [...state.unlocked, card.battle_id] : state.unlocked,
    },
  }));
}

export function survivalDifficulty(position: number): number {
  if (position <= 10) return 1;
  if (position <= 25) return 2;
  return 3;
}

export function drawSurvival(deck: Deck, state: DrawState, position: number, random = Math.random): Draw | undefined {
  const tier = survivalDifficulty(position);
  for (const allowRefill of [false, true]) {
    const options = mechanics
      .map(mechanic => ({ mechanic, draws: availableDraws(deck, state, mechanic, tier, allowRefill) }))
      .filter(option => option.draws.length);
    const chosen = weightedPick(options, option => survivalWeights[option.mechanic], random);
    // Cards of the current tier come up three times as often as easier ones.
    if (chosen) return weightedPick(chosen.draws, draw => draw.card.difficulty === tier ? 3 : 1, random);
  }
}

function attemptRun(deck: Deck, start: DrawState, allowRefill: boolean, random: () => number): Draw[] | undefined {
  const remaining = { ...runCounts };
  const draws: Draw[] = [];
  let state = start;
  while (mechanics.some(mechanic => remaining[mechanic] > 0)) {
    let draw: Draw | undefined;
    for (const mechanic of shuffled(mechanics.filter(mechanic => remaining[mechanic] > 0), random)) {
      let choices = availableDraws(deck, state, mechanic, 3, allowRefill);
      if (mechanic === "cc" && remaining.ch > 0) {
        // Favour battles that still have Count the Host cards, so the Run can deal its three.
        const factBattles = new Set(deck.ch.filter(card => !state.seen.ch.includes(card.id)).map(card => card.battle_id));
        const useful = choices.filter(draw => factBattles.has(draw.card.battle_id));
        if (useful.length) choices = useful;
      }
      if (!choices.length) continue;
      draw = choices[Math.floor(random() * choices.length)];
      remaining[mechanic]--;
      break;
    }
    if (!draw) return;
    draws.push(draw);
    state = draw.state;
  }
  return draws;
}

export function planRun(deck: Deck, state: DrawState, random = Math.random): Draw[] | undefined {
  if (mechanics.some(mechanic => deck[mechanic].length === 0)) return;
  // Prefer runs without repeats; repeat seen cards only if no fresh run can be dealt.
  for (const allowRefill of [false, true]) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const run = attemptRun(deck, state, allowRefill, random);
      if (run) return run;
    }
  }
}
