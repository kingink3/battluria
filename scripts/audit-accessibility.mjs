import { appendFile } from "node:fs/promises";
import { startFlow } from "lighthouse";
import puppeteer from "puppeteer-core";

const site = "http://127.0.0.1:4173/";
const preview = new URL("preview/", site).href;
const results = [];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--no-sandbox"],
});

try {
  for (const viewport of [{ width: 390, height: 844, isMobile: true }, { width: 1440, height: 900 }]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    const flow = await startFlow(page, { flags: { onlyCategories: ["accessibility"], disableScreenEmulation: true } });

    async function snapshot(name) {
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (overflow) throw new Error(`Horizontal overflow on ${name} at ${viewport.width}px`);
      await flow.snapshot({ name });
    }

    await page.goto(site);
    await page.waitForSelector(".home-actions");
    await snapshot("Home (checked edition)");
    await page.goto(preview);
    await page.waitForSelector(".home-actions");
    await snapshot("Home (preview edition)");
    await page.click(".home-actions button:first-child");

    const audited = new Set();
    for (let round = 1; round <= 10 && audited.size < 3; round++) {
      await page.waitForSelector(".question");
      const name = await page.$eval("h1", heading => heading.textContent);
      if (!audited.has(name)) {
        await snapshot(`${name} card`);
        audited.add(name);
      }
      if (audited.size === 3) break;
      if (await page.$(".guess-form")) {
        // No preset answer: type one so Submit is enabled.
        await page.type(".guess-form input[type='number']", name.includes("Century") ? "1500" : "1000");
        await page.click(".guess-form button.primary");
      } else {
        await page.click(".option-list button:first-child");
        await page.waitForSelector(".hindsight-options button");
        await page.click(".hindsight-options button:first-child");
      }
      await page.waitForSelector(".reveal");
      if (round < 10) await page.click("main > button.primary");
    }
    if (audited.size !== 3) throw new Error("The preview Run must include all three card mechanics.");

    const { steps } = await flow.createFlowResult();
    for (const { name, lhr } of steps) {
      const score = Math.round((lhr.categories.accessibility.score ?? 0) * 100);
      results.push({ name, width: viewport.width, score });
    }
    await page.close();
  }
} finally {
  await browser.close();
}

const report = ["| Screen | Width | Lighthouse accessibility |", "| --- | ---: | ---: |",
  ...results.map(({ name, width, score }) => `| ${name} | ${width}px | ${score} |`), ""].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
if (results.some(({ score }) => score < 90)) process.exitCode = 1;
