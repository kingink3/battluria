# Historia of Battluria - v1 spec (solo web game)

Owner: Igor · Builder: Codex · Content: Claude (drafts with sources) + Igor (spot-checks)
Status: v1 build spec, 2026-12-05
Language of the game UI and content: **English**

---

## 1. What we are building

A free, single-player browser game about the history of warfare, 12th-19th century. The player answers short cards of three kinds, scores points, and slowly fills a personal collection of battles and a timeline of eras. No accounts, no backend, no social features.

Audience for v1: **history enthusiasts** (know Agincourt and Trafalgar, are not reenactors). No expert/reenactor cards in v1.

## 2. Out of scope for v1

- Accounts, login, server, database, analytics that send data anywhere.
- Sharing, leaderboards, friends, daily puzzle.
- Party / multiplayer mode (planned later on top of the same content).
- Expert/reenactor difficulty tier.
- Any Warhammer / Games Workshop names, lore or art.

---

## 3. Game modes

### 3.1 Campaign Run (“Run”)
- 10 cards drawn from all three mechanics, mixed: 4 Commander’s Call, 3 Count the Host, 3 Which Century.
- Each card scores 0-100. Run score = sum (max 1,000).
- End screen: score, best Run score, cards answered correctly, newly unlocked battles, era progress gained.

### 3.2 Last Stand (“Survival”)
- Endless cards from all three mechanics, mixed at random.
- Player has **3 lives**. A card is a **miss** when it scores below 50 (see §4). Each miss costs a life.
- Score = cards survived: every card answered while at least one life remains, so a miss that does not cost the last life still counts. Total points are shown too.
- Difficulty ramp: cards are drawn by `difficulty` field - cards 1-10 from difficulty 1, 11-25 from 1-2, 26+ from 1-3. Within the allowed pool a card of the current tier is three times as likely as an easier one (all difficulty levels are still within the enthusiast audience).
- Mechanic weights: Commander's Call 1, Count the Host 2, Which Century 2 (a wrong commander's decision is a sure miss, so it comes up less often).
- End screen: cards survived, best Survival, unlocks.

### 3.3 Card selection rules (both modes)
- Never repeat a card until the player has seen every eligible card of that mechanic (track `seen` per mechanic; reset per mechanic when exhausted). A card counts as seen once it is answered.
- Never show two cards about the same battle in a row.
- A Count the Host card about a battle is dealt only after that battle's Commander's Call has been played (the battle is unlocked, or its CC came earlier in the same Run). CH cards with `battle_id: null` are always eligible.

---

## 4. Mechanics and scoring

### 4.1 Commander’s Call (CC)
- Screen: eyebrow with region · season · century (e.g. “Holy Land · Summer · 12th century”). The battle name is **hidden**.
- Situation text (≤ 420 characters) + three options A/B/C (≤ 80 characters each).
- Step 1, "What did the commander do?": the player taps an option. The screen then shows whether it matched, the historical letter and the one-line decision.
- Step 2, "Was it the right call?": a yes/no question from the card's `hindsight` field about how the decision turned out (e.g. "Did the army reach Tiberias?"). It is asked before the outcome is shown.
- Reveal screen: battle name and date, both answers, outcome paragraph, sources (as links), illustration.
- Scoring: 70 for the historical decision + 30 for the hindsight answer. Miss threshold: < 50 (i.e. a wrong decision is a miss, a wrong hindsight answer alone is not).

### 4.2 Count the Host (“How many were there?”) (CH)
- Screen: question, unit (e.g. “ships of the line”, “days”, “km”), a numeric input with a slider. The slider is logarithmic on one shared scale, 1-1,000,000, for every card, so its ends never hint at the answer.
- No preset answer: the input starts empty, the slider thumb is hidden until touched, and Submit stays disabled until there is a valid number. The same applies to Which Century.
- Answer is either an exact number (`value`) or a historians’ range (`low`-`high`).
- Scoring:
  - Let target interval T = [low, high] (for exact, low = high = value).
  - If guess is inside T → 100.
  - Otherwise r = guess / nearest edge of T, or its inverse, whichever is ≥ 1.
  - Score = round(100 × max(0, 1 − log(r) / log(3))). (r = 1.1 → ~91, r = 1.5 → ~63, r = 2 → ~37, r ≥ 3 → 0.)
- Miss threshold: < 50.
- Reveal: the true value or range, one sentence of context, sources. If it is a range, say why (“estimates differ”).

### 4.3 Which Century? (WC)
- Screen: one photo of a real museum object (armour, weapon, costume, banner, ship model…) with its object type only (e.g. “Close helmet”), no date.
- Player sets a year on a slider 1100-1900 (step 5).
- Answer: object date range from museum metadata (`year_low`-`year_high`).
- Scoring: d = distance in years from guess to the range (0 if inside). Score = round(100 × max(0, 1 − d / 150)). Miss threshold: < 50 (i.e. more than 75 years off).
- Reveal: object title, date as the museum gives it, museum name, link to the object page, licence.

---

## 5. Progress (all local)

### 5.1 Personal records
- Best Run score, best Survival (cards survived), total cards answered, accuracy per mechanic.

### 5.2 Codex of Battles (collection)
- One entry per battle that has a CC card.
- Unlocked the first time the player plays that battle’s CC card (right or wrong).
- Locked entries show as a dark silhouette frame with “?” and century only.
- Unlocked entry page: name, date, place, sides, commanders, the decision, the outcome, illustration, sources, and the CH cards linked to that battle (“facts you have estimated”).
- Codex screen shows “X / N battles”.

### 5.3 Timeline of Eras
- Eight segments: 12th … 19th century.
- Every card has a `century` field. Each correct answer (any card scoring ≥ 50) adds one mark to that century.
- A segment is **forged** at 10 marks (show it filled). Partial fill is shown proportionally.
- Shown on the home screen as a horizontal engraved band.

### 5.4 Storage
- `localStorage`, one key `battluria.v1`, JSON with a `schemaVersion`. Wrap every read/write in try/catch; if storage is unavailable the game still works without saving.
- A “Reset progress” button in Settings with a confirm step.

---

## 6. Content

### 6.1 Volume for v1 - 200 cards

| Mechanic | Cards | Notes |
|---|---|---|
| Commander’s Call | 60 | = 60 battles in the Codex |
| Count the Host | 80 | linked to those battles; prefer facts where sources agree |
| Which Century? | 60 | real museum objects, CC0 |

Spread across centuries: aim for at least 15 cards per century, 12th-19th. Answer letters in CC must be balanced: no letter above 40%.

Content is written by Claude in batches with 1-2 sources per card and fact-checked by Claude against at least one non-Wikipedia source; Igor may spot-check. **Codex does not write historical content.** For the build, use the seed files (8 CC cards, 4 CH cards) and placeholders for the rest.

### 6.2 Files and schema

```
content/
  commanders-call.json
  count-the-host.json
  which-century.json
  battles.json          (Codex entries; may be generated from CC cards)
  images/
    illustrations/      (generated art, see §7.3)
    objects/            (museum photos for WC)
```

Shared fields on every card:

```json
{
  "id": "cc-hattin-1187",
  "mechanic": "cc | ch | wc",
  "battle_id": "hattin-1187",      // null for most WC cards
  "century": 12,
  "difficulty": 1,                 // 1-3
  "sources": [{ "title": "…", "url": "https://… or null for a printed book" }],
  "status": "draft | checked"      // only "checked" cards ship in production builds
}
```

Commander’s Call extra fields: `eyebrow`, `situation`, `options` {A,B,C}, `answer`, `hindsight` {`question`, `answer`: yes | no}, `battle_name`, `date_label`, `decision`, `outcome`, `illustration` (path or null).

Count the Host extra fields: `question`, `unit`, `value` or `low`+`high` (whole numbers, 10-1,000,000), `context`.

Content rules for writers:
- A card's numbers must not appear in its battle's Commander's Call (situation, options, decision, outcome, hindsight), as digits or words. Avoid near-giveaways too ("hundreds of", "twice your size").
- Count the Host answers are real estimates: at least 10, no codes or serial numbers.
- Commander's Call options should be of similar length. Where an adviser appears in the situation, the commander does not always go against the advice.
- A card is `checked` only when its key facts are confirmed by at least one source other than Wikipedia.

Which Century extra fields: `object_type`, `image`, `title`, `museum`, `object_url`, `date_label`, `year_low`, `year_high`, `licence`.

### 6.3 Validation script - `npm run validate`
Fails the build if:
- a card breaks the JSON Schema, or ids are not unique;
- a card has no source (CC, CH) or no `object_url` + `licence` (WC);
- a WC image file is missing, or its licence is not CC0 / public domain;
- CC answer letters exceed 40% for any letter, or hindsight answers exceed 60% yes or no;
- the right CC option is the single longest option in more than 40% of cards;
- a CH card has `low > high`, an answer outside 10-1,000,000, or an answer that appears (as digits or words) in its battle's CC card;
- a WC museum date range is wider than 50 years;
- a card with `status: "draft"` is included in a production build.

---

## 7. Design

### 7.1 Direction
**Black and white only.** The look of an old copperplate engraving / woodcut book (fine hatching, cross-hatching, etched borders) crossed with dark **biomechanical** ornament - bones, vertebrae, ribbed tubes and machinery fused into the frames, in the spirit of H. R. Giger. History is the content; the biomechanical layer is the frame around it, never on the historical objects themselves.

- Palette: paper `#F2F0EA`, ink `#111111`, two greys for hatching tones (`#6E6E6E`, `#BDBDBD`). No colour, except optional pure red `#B00000` reserved for a lost life in Survival.
- Light theme by default (ink on paper). Optional dark theme (paper on ink) - nice to have.
- Typography (Google Fonts): titles and logo in a blackletter or engraved display face (e.g. *UnifrakturMaguntia* for the logo only, *IM Fell English SC* for headings); body text in *IM Fell English* or *EB Garamond*. Body ≥ 18 px on mobile; keep contrast ≥ 4.5:1.
- Motion: minimal - ink-wipe or page-turn transitions ≤ 300 ms; respect `prefers-reduced-motion`.
- Mobile-first (most play will be on a phone), works on desktop.

### 7.2 Screens
Home (logo, Run, Last Stand, Codex, Timeline band, Settings) · Card (one per mechanic) · Reveal · Run end · Survival end · Codex grid · Codex entry · Settings (reset, about, sources & licences page).

### 7.3 Generated art - what may and may not be generated
- **May be generated** in the engraving × biomechanical style: logo, title plate, frames and borders, buttons, life icons, Codex locked silhouette, empty-state art, and one illustration per battle for the CC reveal and Codex entry.
- Battle illustrations are **evocative, not documentary**: show the scene (ships closing, cavalry charging, a chain across a harbour) and caption them “Illustration”. Do not draw recognisable portraits of real commanders.
- **Must not be generated:** images for Which Century? Those must be real museum photos, because the player dates them from real details. Process them to greyscale with mild contrast only - no stylisation that changes details.
- Prompting tip: describe the style in words (copperplate engraving, cross-hatching, biomechanical ornament of bone and machinery, black ink on off-white paper) rather than relying on an artist’s name; some image models refuse artist names.
- Keep a `content/images/illustrations/PROMPTS.md` with the prompt used for each image.
- Images: WebP, ≤ 200 KB each, `width`/`height` set, lazy-loaded.

### 7.4 Museum images for Which Century?
- Source: open-access collections that publish CC0 images and object dates - e.g. The Metropolitan Museum of Art Open Access API (fields such as public-domain flag, object begin/end dates - **verify field names in the current API docs**), Rijksmuseum, Cleveland Museum of Art.
- Store `object_url`, `museum`, `licence`, `date_label`, `year_low`, `year_high` from the museum’s own metadata. Claude selects the objects; Codex writes a small script to download and convert them.

---

## 8. Tech

- Vite + TypeScript, no UI framework (or Preact if needed). No backend.
- Content loaded from the JSON files at build time.
- Deploy: GitHub Pages with a custom domain (same setup as disc_central). Repo suggestion: `kingink3/battluria`.
- Also runs as a Telegram Mini App from the same Pages build (Back button and safe areas handled; see README).
- Accessibility: all controls reachable by keyboard; sliders have numeric inputs as an alternative; images have alt text (WC alt text must not give away the date).
- Performance: first load ≤ 500 KB excluding images.

---

## 9. Acceptance criteria for v1 build

1. Home → Run → 10 mixed cards → end screen works on iPhone Safari and desktop Chrome.
2. Last Stand ends after 3 misses; best result is saved and survives a reload.
3. All three mechanics score exactly as in §4 (unit tests for the three scoring functions, including edge cases: exact value, range, guess inside range, r ≥ 3, WC guess inside date range).
4. Codex unlocks a battle after its CC card is played; locked entries show silhouettes.
5. Timeline band fills per century as in §5.3.
6. No card repeats within a mechanic until that mechanic’s pool is exhausted.
7. `npm run validate` passes on the seed content and fails on a deliberately broken sample.
8. Black-and-white engraving look applied across all screens; no colour except the optional red for lost lives.
9. Sources & licences page lists every image licence and every content source.

## 10. Build order

1. Scaffold, content schema, validation script, seed content loaded.
2. Commander’s Call card + reveal + Run mode (CC only).
3. Count the Host + Which Century (with 3-5 placeholder museum images).
4. Last Stand, records, Codex, Timeline.
5. Visual design pass (engraving × biomechanical), generated art.
6. Deploy to custom domain.
