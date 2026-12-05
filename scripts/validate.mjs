import { readDeck, validateDeck } from "./content.mjs";

try {
  const deck = readDeck();
  const errors = validateDeck(deck);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("Validated " + Object.values(deck).flat().length + " cards.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
