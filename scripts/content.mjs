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
        if (card.illustration && !imageExists(card.illustration)) fail("missing illustration");
      } else if (mechanic === "ch") {
        const low = card.value ?? card.low;
        const high = card.value ?? card.high;
        if (card.min >= card.max || low > high || low < card.min || high > card.max) {
          fail("expected min < max and min � answer low � answer high � max");
        }
      } else {
        if (card.year_low > card.year_high) fail("year_low exceeds year_high");
        if (!imageExists(card.image)) fail("missing object image");
      }
    }

    // Editorial balance is a property of the full collection, including drafts.
    if (mechanic === "cc" && !production) {
      for (const [letter, count] of Object.entries(letters)) {
        if (count * 5 > cards.length * 2) errors.push(file + ": " + letter + " exceeds 40% of answers");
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
