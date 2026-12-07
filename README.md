# Historia of Battluria

A solo browser game about warfare in the 12th-19th centuries. Make the commander's call,
estimate the size of the host, and date a museum object.

See [SPEC.md](SPEC.md) for the game rules.

## Run and check

Use Node.js 22. Node.js 20.19 or later also works.

```sh
npm ci
npm run dev
npm run validate
npm test
npm run build
npm run preview
```

- `npm run dev` starts Vite with drafts, including the seed cards.
- `npm run validate` checks the three JSON decks, image files, numeric ranges and CC answer balance.
- `npm test` runs the Vitest scoring, selection, content validation and Telegram detection tests.
- `npm run build` type-checks and builds the checked cards into `dist/`. Which Century? has only
  draft placeholders so far, so this edition offers Last Stand but not Run until real museum objects arrive.
- `npm run preview` builds and serves a playable draft edition from `dist-preview/`.
  Use `npx vite preview` after `npm run build` to inspect the checked-only build.
- `npm run build -- --include-drafts` produces the draft edition without starting a server.
  Both dev and preview pass this switch by default. The equivalent environment setting is
  `BATTLURIA_INCLUDE_DRAFTS=1`.

## GitHub Pages

Select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**.
The Pages workflow builds both editions on pull requests to `main`. A push to `main`
publishes the checked edition at the site root and the draft edition at `/preview/`.
The preview is a public playtest. It includes cards awaiting review.

The workflow stages `dist-preview/` as `dist/preview/`. To check the same layout locally after
building both editions, copy `dist-preview/` into `dist/preview/` and run `npx vite preview`.

For a future custom subdomain, enter it under **Settings → Pages → Custom domain**, then
add a DNS **CNAME** record pointing that subdomain to `kingink3.github.io`. After DNS validation,
enable **Enforce HTTPS**. The Actions publishing source uses the repository setting for the
domain. See [GitHub’s custom domain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

## Telegram Mini App

1. Open [@BotFather](https://t.me/BotFather) and pick a bot, or create one with `/newbot`.
2. Send `/newapp`, choose the bot and follow the prompts. Use the HTTPS GitHub Pages URL
   (`https://kingink3.github.io/battluria/`, or the configured Pages domain) as the Web App URL.
   The app's short name gives you a direct launch link at `https://t.me/<bot_username>/<short_name>`.
3. To launch the game from the bot chat, open **Bot Settings > Menu Button** in BotFather
   or send `/setmenubutton`. Choose the bot, enter the same Pages URL and set a label such as
   **Play Battluria**.

Both launch methods use the existing Pages build. The Pages workflow tests Telegram startup,
Back navigation and safe areas in Chromium with a mocked Telegram SDK.

## Content layout

| Path | Contents |
| --- | --- |
| `content/commanders-call.json` | Commander's Call situations, answers and historical reveals |
| `content/count-the-host.json` | Numeric questions with an exact answer or an inclusive range |
| `content/which-century.json` | Object photos, dating ranges and image credits |
| `content/cards.schema.json` | JSON Schema for all three card types |
| `content/images/objects/` | Which Century? images |
| `content/images/illustrations/` | Optional battle illustrations |

Each deck is a JSON array. Keep IDs unique and stable. The Codex derives battle entries
from Commander's Call and links played Count the Host cards by `battle_id`. A CC card can
also supply `place`, `sides` and `commanders`. When adding an illustration, supply its
`illustration_licence` for the credits page.

A museum object card needs the museum's URL, date interval, image and CC0 or public-domain
licence. The three schematic images shipped here are original CC0-1.0 development placeholders.
Those cards have `placeholder: true`, `status: "draft"`, synthetic dates, and null museum metadata.

A battle's Count the Host cards are dealt only after its Commander's Call has been played, and
`npm run validate` rejects a Count the Host answer that its Commander's Call already gives away.

The game remembers which cards have been answered per mechanic. In Last Stand, exhaustion is
measured within the cards eligible at the current difficulty cap. The starter deck has fewer
than ten difficulty 1 cards, so eligible cards can cycle before the first difficulty increase.
The two modes never put the same battle in consecutive turns.

Records, the Codex, the timeline and recent card history are stored in the browser under
`battluria.v1`. Settings can reset progress after confirmation.
