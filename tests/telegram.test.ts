import { describe, expect, it } from "vitest";
import { isTelegramLaunch } from "../src/telegram";

describe("Telegram launch detection", () => {
  it("accepts a native WebView proxy without a launch hash", () => {
    expect(isTelegramLaunch("", {})).toBe(true);
  });

  it("accepts the tgWebAppData launch key in the hash", () => {
    expect(isTelegramLaunch("#tgWebAppVersion=8.0&tgWebAppData=query_id%3Dtest")).toBe(true);
    expect(isTelegramLaunch("#tgWebAppData=")).toBe(true);
  });

  it("ignores ordinary anchors and unrelated hash keys or values", () => {
    for (const hash of ["", "#main", "#not_tgWebAppData=x", "#ref=tgWebAppData", "#tgWebAppVersion=8.0"]) {
      expect(isTelegramLaunch(hash)).toBe(false);
    }
  });
});
