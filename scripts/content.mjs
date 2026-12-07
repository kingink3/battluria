import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const contentRoot = new URL("../content/", import.meta.url);
const files = {
  cc: "commanders-call.json",
  ch: "count-the-host.json",
  wc: "which-century.json",
};
const read = (file) => JSON.parse(readFileSync(new URL(file, contentRoot), "utf8"));
const schema = read("cards.schema.json");
const ajv = new Ajv2020({ allErrors: true, strictRequired: false });
ajv.addSchema(schema);
const validators = Object.fromEntries(Object.keys(files).map(mechanic => [
  mechanic,
  ajv.compile({ $ref: schema.$id + "#/$defs/" + mechanic }),
]));

export function readDeck() {
  return Object.fromEntries(Object.entries(files).map(([mechanic, file]) => [mechanic, read(file)]));
}

export function contentAsset(path) {
  return path.replace(/^content\//, "");
}

function imageExists(path) {
  try {
    return statSync(fileURLToPath(new URL(contentAsset(path), contentRoot))).isFile();
  } catch {
    return false;
  }
}

const units = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const scales = { hundred: 100, thousand: 1000, million: 1000000 };

/** Every number written in a text, as digits ("12,500", "70-80") or words ("seven hundred", "twenty-one"). */
export function numbersIn(text) {
  const found = new Set();
  const plain = text.toLowerCase()
    .replace(/(\d),(\d{3})/g, "$1$2")
    .replace(/\b(?:a|an)\s+(hundred|thousand|million)\b/g, "one $1");
  for (const match of plain.matchAll(/\d+(?:\.\d+)?/g)) found.add(Number(match[0]));

  let total = 0;
  let current = 0;
  let open = false;
  const flush = () => {
    if (open) found.add(total + current);
    total = 0;
    current = 0;
    open = false;
  };
  // Words separated by spaces or hyphens can form one number; punctuation ends it.
  for (const word of plain.replace(/[^a-z\s-]+/g, " | ").split(/[\s-]+/)) {
    if (word in units && open && current % 10 !== 0) flush();
    if (word in units) {
      current += units[word];
      open = true;
    } else if (word in scales && open) {
      if (scales[word] === 100) current *= 100;
      else {
        total += current * scales[word];
        current = 0;
      }
    } else if (word !== "and" || !open) {
      flush();
    }
  }
  flush();
  return found;
}

function commanderText(card) {
  return [card.situation, card.decision, card.outcome, card.hindsight.question, ...Object.values(card.options)].join(" ");
}

export function validateDeck(deck, { production = false } = {}) {
  const errors = [];
  const ids = new Set();

  for (const [mechanic, file] of Object.entries(files)) {
    const cards = deck[mechanic];
    const validate = validators[mechanic];
    if (!Array.isArray(cards)) {
      errors.push(file + " must contain an array of cards");
      continue;
    }

    const letters = { A: 0, B: 0, C: 0 };
    const hindsight = { yes: 0, no: 0 };
    let longestCorrect = 0;
    for (const [index, card] of cards.entries()) {
      const where = file + "[" + index + "]";
      if (!validate(card)) {
        errors.push(where + ": " + ajv.errorsText(validate.errors));
        continue;
      }

      const fail = message => errors.push(where + " (" + card.id + "): " + message);
      if (ids.has(card.id)) fail("duplicate card ID");
      ids.add(card.id);
      if (production && card.status !== "checked") fail("draft in the production deck");

      if (mechanic === "cc") {
        letters[card.answer]++;
        hindsight[card.hindsight.answer]++;
        const lengths = Object.entries(card.options).map(([letter, text]) => [letter, text.length]);
        const longest = Math.max(...lengths.map(([, length]) => length));
        const longestLetters = lengths.filter(([, length]) => length === longest);
        if (longestLetters.length === 1 && longestLetters[0][0] === card.answer) longestCorrect++;
        if (card.illustration && !imageExists(card.illustration)) fail("missing illustration");
      } else if (mechanic === "ch") {
        const low = card.value ?? card.low;
        const high = card.value ?? card.high;
        if (low > high) fail("answer low exceeds answer high");
        if (card.battle_id !== null) {
          const battle = (deck.cc ?? []).find(commander => commander.battle_id === card.battle_id);
          if (!battle) fail("battle_id has no Commander's Call card");
          else if (battle.hindsight) {
            const numbers = numbersIn(commanderText(battle));
            for (const answer of new Set([low, high])) {
              if (numbers.has(answer)) fail("answer " + answer + " already appears in " + battle.id);
            }
          }
        }
      } else {
        if (card.year_low > card.year_high) fail("year_low exceeds year_high");
        if (card.year_high - card.year_low > 50) fail("museum date range is wider than 50 years");
        if (!imageExists(card.image)) fail("missing object image");
      }
    }

    // Editorial balance is a property of the full collection, including drafts.
    if (mechanic === "cc" && !production) {
      for (const [letter, count] of Object.entries(letters)) {
        if (count * 5 > cards.length * 2) errors.push(file + ": " + letter + " exceeds 40% of answers");
      }
      for (const [answer, count] of Object.entries(hindsight)) {
        if (count * 5 > cards.length * 3) errors.push(file + ": hindsight " + answer + " exceeds 60% of answers");
      }
      if (longestCorrect * 5 > cards.length * 2) {
        errors.push(file + ": the right answer is the longest option in more than 40% of cards");
      }
    }
  }
  return errors;
}

export function loadDeck(includeDrafts) {
  const deck = readDeck();
  const errors = validateDeck(deck);
  if (errors.length) throw new Error(errors.join("\n"));
  if (includeDrafts) return deck;

  const published = Object.fromEntries(Object.entries(deck).map(([mechanic, cards]) => [
    mechanic, cards.filter(card => card.status === "checked"),
  ]));
  const productionErrors = validateDeck(published, { production: true });
  if (productionErrors.length) throw new Error(productionErrors.join("\n"));
  return published;
}
