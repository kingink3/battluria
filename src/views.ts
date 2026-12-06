import {
  centuries, mechanics, mechanicNames, type Card, type Century, type CommanderCard,
  type HostCard, type Letter, type Source,
} from "./cards";
import { button, element, link, list, number, ordinalCentury, paragraph } from "./dom";
import type { Progress } from "./progress";

export type Guess = Letter | number;

export function sources(items: Source[], heading: "h2" | "h3" = "h3"): HTMLElement {
  const section = element("section", undefined, "sources");
  section.append(element(heading, "Sources"));
  section.append(list(items.map(source => source.url ? link(source.title, source.url) : source.title)));
  return section;
}

function illustration(card: CommanderCard): HTMLElement {
  const figure = element("figure", undefined, "battle-illustration");
  const plate = element("div", undefined, "illustration-plate");
  if (card.illustration) {
    const image = element("img");
    image.src = card.illustration;
    image.alt = "Illustration of " + card.battle_name;
    image.loading = "lazy";
    image.width = 720;
    image.height = 480;
    plate.append(image);
  } else {
    plate.classList.add("illustration-placeholder");
    plate.setAttribute("aria-hidden", "true");
  }
  const caption = card.illustration ? "Illustration" : "Illustration pending";
  figure.append(plate, element("figcaption", caption));
  return figure;
}

export function timeline(marks: Progress["marks"]): HTMLElement {
  const section = element("section", undefined, "panel era-panel");
  section.append(element("h2", "Timeline of Eras"));
  const segments = element("ol", undefined, "timeline");
  for (const century of centuries) {
    const count = Math.min(marks[century], 10);
    const segment = element("li");
    const progress = element("progress");
    progress.max = 10;
    progress.value = count;
    progress.setAttribute("aria-label", ordinalCentury(century) + " · " + count + " of 10 marks");
    segment.append(element("span", century + "th"), progress, element("small", count === 10 ? "Forged" : count + "/10"));
    segments.append(segment);
  }
  section.append(segments);
  return section;
}

export function records(progress: Progress): HTMLElement {
  const section = element("section", undefined, "panel");
  const total = mechanics.reduce((sum, mechanic) => sum + progress.stats[mechanic].answered, 0);
  section.append(element("h2", "Personal records"));
  section.append(list([
    "Best Run · " + number.format(progress.bestRun) + " / 1,000",
    "Best Last Stand · " + number.format(progress.bestSurvival) + " cards survived",
    "Total cards answered · " + number.format(total),
  ]));
  const stats = mechanics.map(mechanic => {
    const { answered, correct } = progress.stats[mechanic];
    const accuracy = answered ? Math.round(correct / answered * 100) + "%" : "-";
    return mechanicNames[mechanic] + " · " + accuracy;
  });
  section.append(element("h3", "Accuracy"), list(stats));
  return section;
}

function guessForm(card: HostCard | Extract<Card, { mechanic: "wc" }>, onAnswer: (guess: number) => void) {
  const host = card.mechanic === "ch";
  const min = host ? card.min : 1100;
  const max = host ? card.max : 1900;
  const defaultValue = host ? Math.min(max, Math.max(min, Math.round(Math.sqrt(min * max)))) : 1500;

  const form = element("form", undefined, "guess-form");
  const inputLabel = element("label", host ? "Your estimate · " + card.unit : "Your year");
  const input = element("input");
  input.type = "number";
  input.inputMode = host ? "decimal" : "numeric";
  input.min = String(min);
  input.max = String(max);
  input.step = host ? "any" : "5";
  input.value = String(defaultValue);
  input.required = true;
  inputLabel.append(input);

  const slider = element("input");
  slider.type = "range";
  slider.id = "guess-slider";
  slider.min = host ? "0" : String(min);
  slider.max = host ? "1000" : String(max);
  slider.step = host ? "1" : "5";
  slider.setAttribute("aria-label", host ? "Estimate on a logarithmic scale" : "Year");

  const sliderValue = (guess: number) => host
    ? Math.round(1000 * Math.log(guess / min) / Math.log(max / min)) : guess;

  function syncSlider(guess: number) {
    slider.value = String(sliderValue(guess));
    slider.setAttribute("aria-valuetext", number.format(guess) + (host ? " " + card.unit : ""));
  }
  syncSlider(defaultValue);
  input.addEventListener("input", () => {
    if (input.validity.valid) syncSlider(input.valueAsNumber);
  });
  slider.addEventListener("input", () => {
    const position = slider.valueAsNumber;
    let guess = position;
    if (host) {
      const scaled = min * Math.exp(Math.log(max / min) * position / 1000);
      guess = position === 0 ? min : position === 1000 ? max
        : Math.min(max, Math.max(min, Number(scaled.toPrecision(3))));
    }
    input.value = String(guess);
    slider.setAttribute("aria-valuetext", number.format(guess) + (host ? " " + card.unit : ""));
  });

  const ends = element("div", undefined, "scale-ends");
  ends.append(element("span", number.format(min)), element("span", number.format(max)));
  const submit = element("button", "Submit answer", "primary");
  form.append(inputLabel, slider, ends, submit);
  form.addEventListener("submit", event => {
    event.preventDefault();
    onAnswer(input.valueAsNumber);
  });
  return form;
}

export function question(card: Card, onAnswer: (guess: Guess) => void): HTMLElement {
  const panel = element("section", undefined, "panel question");
  if (card.mechanic === "cc") {
    panel.append(paragraph(card.eyebrow, "eyebrow"), paragraph(card.situation));
    const options = element("div", undefined, "option-list");
    for (const letter of ["A", "B", "C"] as const) {
      const option = button(card.options[letter], () => onAnswer(letter));
      option.prepend(element("span", letter, "option-letter"), " ");
      options.append(option);
    }
    panel.append(options);
  } else {
    if (card.mechanic === "ch") {
      panel.append(element("h2", card.question));
    } else {
      const image = element("img", undefined, "object-image");
      image.src = card.image;
      image.alt = card.object_type;
      image.width = 480;
      image.height = 300;
      const frame = element("figure", undefined, "object-frame");
      frame.append(image);
      panel.append(element("h2", card.object_type), frame);
      if (card.placeholder) panel.append(paragraph("Draft placeholder · the date is for testing."));
    }
    panel.append(guessForm(card, onAnswer));
  }
  return panel;
}

export function hostAnswer(card: HostCard): string {
  return "value" in card
    ? number.format(card.value) + " " + card.unit
    : number.format(card.low) + "-" + number.format(card.high) + " " + card.unit;
}

export function reveal(card: Card, guess: Guess, points: number, correct: boolean): HTMLElement {
  const section = element("section", undefined, "panel reveal");
  section.append(paragraph((correct ? "Hit" : "Miss") + " · " + points + " / 100 points", "result"));
  switch (card.mechanic) {
    case "cc": {
      section.append(element("h2", card.battle_name), paragraph(card.date_label));
      section.append(paragraph("Your answer · " + guess), paragraph("Correct answer · " + card.answer + ". " + card.decision));
      section.append(paragraph(card.outcome), illustration(card));
      break;
    }
    case "ch":
      section.append(element("h2", hostAnswer(card)));
      section.append(paragraph("Your estimate · " + number.format(Number(guess)) + " " + card.unit));
      section.append(paragraph(card.context));
      break;
    case "wc":
      section.append(element("h2", card.title), paragraph(card.date_label), paragraph("Your year · " + guess));
      if (card.museum && card.object_url) section.append(link(card.museum, card.object_url));
      if (card.placeholder) section.append(paragraph("Prototype asset · synthetic date"));
      section.append(paragraph("Image licence · " + card.licence));
      break;
  }
  if (card.sources.length) section.append(sources(card.sources));
  return section;
}

export function battleCollection(
  battles: CommanderCard[], progress: Progress, openBattle: (battle: CommanderCard) => void,
): HTMLElement {
  const section = element("section");
  const unlocked = battles.filter(battle => progress.unlocked.includes(battle.battle_id));
  const count = element("div", undefined, "panel collection-count");
  count.append(paragraph(unlocked.length + " / " + battles.length + " battles"));
  if (!battles.length) count.append(paragraph("Battle entries appear when Commander’s Call cards are available."));
  section.append(count);
  const grid = element("ul", undefined, "codex-grid");
  for (const battle of battles) {
    const entry = element("li");
    if (progress.unlocked.includes(battle.battle_id)) {
      entry.append(button(battle.battle_name, () => openBattle(battle)));
    } else {
      entry.className = "locked";
      entry.append(element("strong", "?", "silhouette"), element("span", ordinalCentury(battle.century)));
    }
    grid.append(entry);
  }
  section.append(grid);
  return section;
}

export function battleEntry(card: CommanderCard, facts: HostCard[], progress: Progress): HTMLElement {
  const section = element("section", undefined, "panel");
  section.append(paragraph(card.date_label));
  if (card.place) section.append(paragraph("Place · " + card.place));
  if (card.sides?.length) section.append(paragraph("Sides · " + card.sides.join(" · ")));
  if (card.commanders?.length) section.append(paragraph("Commanders · " + card.commanders.join(" · ")));
  section.append(element("h2", "Decision"), paragraph(card.decision), element("h2", "Outcome"), paragraph(card.outcome));
  section.append(illustration(card), sources(card.sources));
  const estimated = facts.filter(fact => fact.battle_id === card.battle_id && progress.estimated.includes(fact.id));
  if (estimated.length) {
    section.append(element("h2", "Facts you have estimated"));
    for (const fact of estimated) {
      const detail = element("details");
      detail.append(element("summary", fact.question), paragraph(hostAnswer(fact)), paragraph(fact.context), sources(fact.sources));
      section.append(detail);
    }
  }
  return section;
}

export function allCredits(cards: Card[]): HTMLElement {
  const section = element("section", undefined, "panel");
  const allSources = new Map<string, Source>();
  const images: (string | HTMLElement)[] = [];
  for (const card of cards) {
    for (const source of card.sources) allSources.set(JSON.stringify([source.title, source.url]), source);
    if (card.mechanic === "wc") {
      const holder = element("span");
      holder.append(card.object_url ? link(card.title, card.object_url) : card.title);
      holder.append(" · " + card.licence);
      images.push(holder);
    }
    if (card.mechanic === "cc" && card.illustration) {
      images.push(card.battle_name + " illustration · " + (card.illustration_licence ?? "Licence unavailable"));
    }
  }
  if (allSources.size) section.append(sources([...allSources.values()], "h2"));
  section.append(element("h2", "Image licences"));
  section.append(images.length ? list(images) : paragraph("No images in this edition."));
  return section;
}

export function eraGain(before: Progress["marks"], after: Progress["marks"]): string[] {
  return centuries.filter(century => after[century] > before[century]).map((century: Century) => {
    const difference = after[century] - before[century];
    return ordinalCentury(century) + " · +" + difference + " " + (difference === 1 ? "mark" : "marks");
  });
}
