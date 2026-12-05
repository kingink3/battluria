import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium, webkit, devices } = createRequire(join(process.env.RUNNER_TEMP, "battluria-qa", "package.json"))("playwright");
const cards = ["commanders-call", "count-the-host", "which-century"].flatMap(file =>
  JSON.parse(readFileSync("content/" + file + ".json", "utf8")),
);
const origin = "http://127.0.0.1:4173";

async function ready(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error("Preview did not start at " + url);
}

const title = page => page.locator("main h1").innerText();
const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
const storage = page => page.evaluate(() => JSON.parse(localStorage.getItem("battluria.v1")));
const noOverflow = async page => {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert(fits, "horizontal overflow on " + await title(page));
};

async function playCard(page, correct, state, difficulty) {
  await noOverflow(page);
  const panel = await page.locator(".question").innerText();
  const card = cards.find(card => panel.includes(card.situation ?? card.question ?? card.object_type));
  assert(card, "Unrecognised card " + panel);
  assert(card.difficulty <= difficulty, "card difficulty exceeded the cap");
  assert(card.battle_id === null || card.battle_id !== state?.lastBattle, "same battle twice");

  const available = cards.filter(other => other.mechanic === card.mechanic && other.difficulty <= difficulty);
  const seen = state?.seen[card.mechanic] ?? [];
  if (seen.includes(card.id)) assert(available.every(other => seen.includes(other.id)), "repeat before exhaustion");
  if (card.mechanic === "cc") {
    assert(!panel.includes(card.battle_name), "battle name revealed on question");
    const letter = correct ? card.answer : ["A", "B", "C"].find(letter => letter !== card.answer);
    await click(page, letter + ". " + card.options[letter]);
    assert.equal(await page.locator(".reveal h2").innerText(), card.battle_name);
  } else {
    const slider = page.locator('input[type="range"]');
    const number = page.locator('input[type="number"]');
    await slider.press("Home");
    const low = card.min ?? 1100;
    const high = card.max ?? 1900;
    assert.equal(Number(await number.inputValue()), low);
    await slider.press("End");
    assert.equal(Number(await number.inputValue()), high);
    const guess = card.mechanic === "ch"
      ? (correct ? card.value ?? card.low : high)
      : (correct ? card.year_low : low);
    await number.fill(String(guess));
    await click(page, "Submit answer");
  }
  assert.match(await page.locator(".reveal .result").innerText(), correct ? /^Hit/ : /^Miss/);
  await noOverflow(page);
  return card;
}

async function check(browser, options, label) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  const unknownRequests = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const requestOrigin = new URL(request.url()).origin;
    if (![origin, "https://fonts.googleapis.com", "https://fonts.gstatic.com"].includes(requestOrigin)) {
      unknownRequests.push(request.url());
    }
  });

  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await noOverflow(page);
  await click(page, "Codex of Battles");
  assert.equal(await page.locator(".codex-grid .locked").count(), 8);
  await click(page, "Home");
  let previous = await storage(page);
  await click(page, "Run");
  const mix = { cc: 0, ch: 0, wc: 0 };
  const played = [];
  for (let i = 0; i < 10; i++) {
    const card = await playCard(page, true, previous, 3);
    mix[card.mechanic]++;
    played.push(card);
    previous = await storage(page);
    await click(page, i === 9 ? "See results" : "Next card");
  }
  assert.deepEqual(mix, { cc: 4, ch: 3, wc: 3 });
  assert.equal(new Set(played.map(card => card.id)).size, 10);
  assert.match(await page.locator(".result").innerText(), /1,000 \/ 1,000/);
  const run = await storage(page);
  assert.equal(run.bestRun, 1000);
  assert.equal(run.unlocked.length, 4);
  assert.equal(Object.values(run.marks).reduce((a, b) => a + b), 10);
  await click(page, "Home");
  await click(page, "Codex of Battles");
  assert.equal(await page.locator(".codex-grid .locked").count(), 4);
  const battle = played.find(card => card.mechanic === "cc" &&
    played.some(fact => fact.mechanic === "ch" && fact.battle_id === card.battle_id));
  await click(page, (battle ?? played.find(card => card.mechanic === "cc")).battle_name);
  assert.equal(await page.locator("main").getByRole("heading", { name: "Decision" }).count(), 1);
  if (battle) assert.equal(await page.locator("main details").count(),
    played.filter(fact => fact.mechanic === "ch" && fact.battle_id === battle.battle_id).length);
  await click(page, "Home");
  previous = await storage(page);
  await click(page, "Last Stand");
  for (let position = 1; position <= 30; position++) {
    const cap = position <= 10 ? 1 : position <= 25 ? 2 : 3;
    await playCard(page, position <= 27, previous, cap);
    previous = await storage(page);
    const lives = position <= 27 ? 3 : 30 - position;
    const status = await page.locator(".round-status p").allTextContents();
    assert(status.includes("Lives · " + lives + " / 3"), label + " card " + position + ": " + JSON.stringify(status));
    await click(page, position === 30 ? "See results" : "Next card");
  }
  assert.equal(await title(page), "Last Stand complete");
  assert.equal(await page.locator(".result").innerText(), "Cards survived · 29");
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await title(page), "Historia of Battluria");
  assert.match(await page.locator("main").innerText(), /Best Last Stand · 29 cards survived/);
  assert((await page.locator("progress").evaluateAll(nodes => nodes.some(node => node.value > 0))));
  assert.equal((await storage(page)).bestSurvival, 29);

  await click(page, "Settings");
  await click(page, "Reset progress");
  assert.equal(await page.getByRole("dialog").count(), 1);
  await click(page, "Cancel");
  assert.equal((await storage(page)).bestSurvival, 29);
  await click(page, "Reset progress");
  await click(page, "Reset progress now");
  assert.equal((await storage(page)).bestSurvival, 0);
  await click(page, "Run");
  const shown = await storage(page);
  assert.equal(Object.values(shown.seen).flat().length, 1);
  assert.equal(Object.values(shown.stats).reduce((n, stat) => n + stat.answered, 0), 0);
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.deepEqual((await storage(page)).seen, shown.seen);
  assert.deepEqual(errors, []);
  assert.deepEqual(unknownRequests, []);
  console.log(label + ": Run, Last Stand, difficulty limits, per-mechanic exhaustion, Codex, Timeline, reload, reset and request origins passed.");
  await context.close();
}

await Promise.all([ready(origin), ready("http://127.0.0.1:4174")]);
const desktop = await chromium.launch();
const mobile = await webkit.launch();
try {
  await Promise.all([
    check(desktop, { viewport: { width: 1300, height: 900 } }, "Chromium 1300×900"),
    check(mobile, { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } }, "WebKit 390×844"),
  ]);

  const page = await desktop.newPage();
  await page.goto("http://127.0.0.1:4174", { waitUntil: "domcontentloaded" });
  assert(await page.getByRole("button", { name: "Run", exact: true }).isDisabled());
  assert.equal(await page.getByText("No checked cards are available in this edition.").count(), 1);
  const assets = (await import("node:fs")).readdirSync("dist/assets");
  assert(!assets.some(asset => asset.includes("placeholder")));
  for (const asset of assets.filter(asset => asset.endsWith(".js"))) {
    const source = readFileSync("dist/assets/" + asset, "utf8");
    assert(!source.includes("cc-agincourt-1415") && !source.includes("wc-placeholder"));
  }
  await ready("http://127.0.0.1:5173");
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  assert(await page.getByRole("button", { name: "Run", exact: true }).isEnabled());
  assert.match(await page.locator("main").innerText(), /includes draft cards/);
  await page.close();
  console.log("Dev server includes draft cards.");
  console.log("Checked-only preview: empty starter deck, no draft card IDs or placeholder assets in dist.");
} finally {
  await desktop.close();
  await mobile.close();
}
