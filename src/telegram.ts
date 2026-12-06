interface WebApp {
  ready(): void;
  expand(): void;
  isVersionAtLeast?(version: string): boolean;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  BackButton?: {
    show(): void;
    hide(): void;
    onClick(callback: () => void): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
    TelegramWebviewProxy?: object;
  }
}

const sdk = "https://telegram.org/js/telegram-web-app.js";

export function isTelegramLaunch(hash: string, proxy?: object): boolean {
  return Boolean(proxy) || new URLSearchParams(hash.slice(1)).has("tgWebAppData");
}

export function loadTelegram(canGoBack: () => boolean, goBack: () => void): () => void {
  if (!isTelegramLaunch(window.location.hash, window.TelegramWebviewProxy)) return () => {};

  let app: WebApp | undefined;
  const syncBackButton = () => {
    if (canGoBack()) app?.BackButton?.show();
    else app?.BackButton?.hide();
  };

  function connect() {
    app = window.Telegram?.WebApp;
    if (!app) return;

    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (viewport) viewport.content += ", viewport-fit=cover";
    const root = document.documentElement;
    root.classList.add("telegram-mini-app");

    const paper = getComputedStyle(root).getPropertyValue("--paper").trim();
    if (app.isVersionAtLeast?.("6.1") ?? true) app.setBackgroundColor?.(paper);
    // Telegram clients before 6.9 only accept colours from their own theme for the header.
    if (app.isVersionAtLeast?.("6.9") ?? true) app.setHeaderColor?.(paper);

    app.BackButton?.onClick(goBack);
    syncBackButton();
    app.ready();
    app.expand();
  }

  if (window.Telegram?.WebApp) {
    connect();
  } else {
    const script = document.createElement("script");
    script.src = sdk;
    script.async = true;
    script.addEventListener("load", connect, { once: true });
    document.head.append(script);
  }
  return syncBackButton;
}
