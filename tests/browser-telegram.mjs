import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const site = "http://127.0.0.1:4173/";
const sdk = "https://telegram.org/js/telegram-web-app.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--no-sandbox"],
});

function installTelegramMock() {
  const state = { ready: 0, expand: 0, backVisible: false };
  const style = document.documentElement.style;
  for (const [side, device, content] of [
    ["top", 24, 48], ["right", 7, 13], ["bottom", 15, 11], ["left", 9, 5],
  ]) {
    style.setProperty("--tg-safe-area-inset-" + side, device + "px");
    style.setProperty("--tg-content-safe-area-inset-" + side, content + "px");
  }
  window.telegramMock = state;
  window.Telegram = {
    WebApp: {
      ready: () => state.ready++,
      expand: () => state.expand++,
      setHeaderColor: color => { state.header = color; },
      setBackgroundColor: color => { state.background = color; },
      BackButton: {
        show: () => { state.backVisible = true; },
        hide: () => { state.backVisible = false; },
        onClick: callback => { window.pressTelegramBack = callback; },
      },
    },
  };
}

async function assertHeading(page, title) {
  await page.getByRole("heading", { level: 1, name: title, exact: true }).waitFor();
}

try {
  const web = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await web.route("https://fonts.googleapis.com/**", route => route.abort());
  const webRequests = [];
  await web.route("https://telegram.org/**", route => {
    webRequests.push(route.request().url());
    return route.abort();
  });
  await web.addInitScript(() => {
    window.Telegram = { WebApp: { ready: () => { window.unexpectedTelegramStartup = true; } } };
  });
  await web.goto(site);
  await assertHeading(web, "Historia of Battluria");
  await web.getByRole("button", { name: "Settings", exact: true }).click();
  await web.getByRole("button", { name: "Reset progress", exact: true }).click();
  await web.getByRole("button", { name: "Cancel", exact: true }).click();
  await web.locator("dialog").waitFor({ state: "hidden" });
  await web.getByRole("button", { name: "Home", exact: true }).click();
  await assertHeading(web, "Historia of Battluria");
  assert.deepEqual(webRequests, []);
  assert.equal(await web.locator('script[src^="https://telegram.org/"]').count(), 0);
  assert.equal(await web.evaluate(() => Boolean(window.unexpectedTelegramStartup)), false);
  assert.equal(await web.locator("html.telegram-mini-app").count(), 0);
  assert.doesNotMatch(await web.locator('meta[name="viewport"]').getAttribute("content"), /viewport-fit/);

  const miniApp = await browser.newPage({ viewport: { width: 384, height: 640 }, isMobile: true, hasTouch: true });
  await miniApp.route("https://fonts.googleapis.com/**", route => route.abort());
  const telegramRequests = [];
  await miniApp.route(sdk, route => {
    telegramRequests.push(route.request().url());
    return route.fulfill({
      contentType: "application/javascript",
      body: "(" + installTelegramMock.toString() + ")();",
    });
  });
  await miniApp.goto(site + "preview/#tgWebAppData=mock");
  await assertHeading(miniApp, "Historia of Battluria");
  await miniApp.waitForFunction(() => window.telegramMock?.expand === 1);
  assert.deepEqual(telegramRequests, [sdk]);
  assert.deepEqual(await miniApp.evaluate(() => window.telegramMock), {
    ready: 1, expand: 1, backVisible: false, header: "#f2f0ea", background: "#f2f0ea",
  });
  assert.match(await miniApp.locator('meta[name="viewport"]').getAttribute("content"), /viewport-fit=cover/);
  assert.equal(await miniApp.locator("body").evaluate(body => getComputedStyle(body).padding), "72px 20px 26px 14px");
  assert.equal(await miniApp.evaluate(() => document.documentElement.scrollWidth), 384);

  await miniApp.getByRole("button", { name: "Settings", exact: true }).click();
  assert.equal(await miniApp.evaluate(() => window.telegramMock.backVisible), true);
  await miniApp.getByRole("button", { name: "Reset progress", exact: true }).click();
  const dialog = miniApp.getByRole("dialog");
  await dialog.waitFor();
  const box = await dialog.boundingBox();
  assert.ok(box.x >= 14 && box.x + box.width <= 364 && box.y >= 72 && box.y + box.height <= 614);
  await miniApp.evaluate(() => window.pressTelegramBack());
  await dialog.waitFor({ state: "hidden" });
  await assertHeading(miniApp, "Settings");
  assert.equal(await miniApp.evaluate(() => window.telegramMock.backVisible), true);
  await miniApp.evaluate(() => window.pressTelegramBack());
  await assertHeading(miniApp, "Historia of Battluria");
  assert.equal(await miniApp.evaluate(() => window.telegramMock.backVisible), false);
} finally {
  await browser.close();
}

console.log("Telegram browser checks passed (384x640 Mini App, 1440x900 browser).");
