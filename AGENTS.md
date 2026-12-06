# Instructions for Codex and other coding agents

«Historia of Battluria» — a free solo browser game about warfare in the 12th–19th centuries.
The project is tracked in the owner's Lab repo (`project-20261205-battluria`); this repo holds code and content only.

- **Read `SPEC.md` first.** It is the source of truth for modes, mechanics, scoring, progress, design and tech.
- **Never push to `main`.** Work on the branch named in the task prompt (`codex/…`) and open a PR
  with the task id (`cx-…`) in the PR title.
- **Do not write or change historical content** (situations, numbers, dates, sources) in `content/`.
  Content is written and checked outside Codex. You may add placeholders only where a task says so,
  marked `status: "draft"`.
- No runtime network calls besides the site's own assets and Google Fonts; no analytics, accounts,
  backend, payments, or domain purchases.
- Before finishing: `npm ci && npm run validate && npm test && npm run build` must pass
  (once these scripts exist). Say in the PR what you checked and at which screen sizes.
- UI and content language: English. Use only the short hyphen `-` in all player-facing text, never `—` or `–`. PR descriptions may be in English.
