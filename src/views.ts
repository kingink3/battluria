import {
  centuries, mechanics, mechanicNames, type Card, type Century, type CommanderCard,
  type HostCard, type Letter, type Source, type YesNo,
} from "./cards";
import { button, element, link, list, number, ordinalCentury, paragraph } from "./dom";
import type { Progress } from "./progress";
import { centuryScale, commanderPoints, hostScale } from "./scoring";

export type CommanderGuess = { letter: Letter; hindsight: YesNo };
export type Guess = CommanderGuess | number;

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
  const min = host ? hostScale.min : centuryScale.min;
  const max = host ? hostScale.max : centuryScale.max;

  const form = element("form", undefined, "guess-form");
  const inputLabel = element("label", host ? "Your estimate · " + card.unit : "Your year");
  const input = element("input");
  input.type = "number";
  input.inputMode = "numeric";
  input.min = String(min);
  input.max = String(max);
  input.step = host ? "1" : String(centuryScale.step);
  // No starting value: a preset number would hand out points for pressing Submit.
  input.value = "";
  input.placeholder = host ? "Type a number" : "Type a year";
  input.required = true;
  inputLabel.append(input);

  const slider = element("input", undefined, "untouched");
  slider.type = "range";
  slider.id = "guess-slider";
  slider.min = host ? "0" : String(min);
  slider.max = host ? "1000" : String(max);
  slider.step = host ? "1" : String(centuryScale.step);
  slider.value = host ? "500" : String((min + max) / 2);
  slider.setAttribute("aria-label", host ? "Estimate on a logarithmic scale" : "Year");
  slider.setAttribute("aria-valuetext", "No answer yet");

  const submit = element("button", "Submit answer", "primary");
  submit.disabled = true;
  const sync = () => { submit.disabled = !(input.value !== "" && input.validity.valid); };

  const sliderValue = (guess: number) => host
    ? Math.round(1000 * Math.log(guess / min) / Math.log(max / min)) : guess;

  function syncSlider(guess: number) {
    slider.classList.remove("untouched");
    slider.value = String(sliderValue(guess));
    slider.setAttribute("aria-valuetext", number.format(guess) + (host ? " " + card.unit : ""));
  }
  input.addEventListener("input", () => {
    if (input.value !== "" && input.validity.valid) syncSlider(input.valueAsNumber);
    sync();
  });
  slider.addEventListener("input", () => {
    slider.classList.remove("untouched");
    const position = slider.valueAsNumber;
    let guess = position;
    if (host) {
      const scaled = min * Math.exp(Math.log(max / min) * position / 1000);
      guess = position === 0 ? min : position === 1000 ? max
        : Math.min(max, Math.max(min, Math.round(Number(scaled.toPrecision(2)))));
    }
    input.value = String(guess);
    slider.setAttribute("aria-valuetext", number.format(guess) + (host ? " " + card.unit : ""));
    sync();
  });

  const ends = element("div", undefined, "scale-ends");
  ends.append(element("span", number.format(min)), element("span", number.format(max)));
  form.append(inputLabel, slider, ends, submit);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!submit.disabled) onAnswer(input.valueAsNumber);
  });
  return form;
}

function commanderSteps(card: CommanderCard, panel: HTMLElement, onAnswer: (guess: Guess) => void): void {
  panel.append(paragraph(card.eyebrow, "eyebrow"), paragraph(card.situation));
  panel.append(element("h2", "What did the commander do?", "step-title"));
  const options = element("div", undefined, "option-list");
  for (const letter of ["A", "B", "C"] as const) {
    const option = button(card.options[letter], () => hindsightStep(letter));
    option.prepend(element("span", letter, "option-letter"), " ");
    options.append(option);
  }
  panel.append(options);

  function hindsightStep(letter: Letter) {
    const right = letter === card.answer;
    const verdict = (right ? "Right call" : "Not what happened") + " · "
      + (right ? commanderPoints.decision : 0) + " / " + commanderPoints.decision + " points";
    const step = element("div", undefined, "hindsight-step");
    step.append(
      paragraph(verdict, "result"),
      paragraph("Your answer · " + letter + ". " + card.options[letter]),
      paragraph("What happened · " + card.answer + ". " + card.decision),
      element("h2", "Was it the right call?", "step-title"),
      paragraph(card.hindsight.question, "hindsight-question"),
    );
    const choices = element("div", undefined, "option-list hindsight-options");
    for (const [answer, label] of [["yes", "Yes"], ["no", "No"]] as const) {
      choices.append(button(label, () => onAnswer({ letter, hindsight: answer })));
    }
    step.append(choices);
    panel.replaceChildren(step);
    step.querySelector("button")?.focus();
  }
}

export function question(card: Card, onAnswer: (guess: Guess) => void): HTMLElement {
  const panel = element("section", undefined, "panel question");
  if (card.mechanic === "cc") {
    commanderSteps(card, panel, onAnswer);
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
      const call = guess as CommanderGuess;
      const yesNo = (value: YesNo) => value === "yes" ? "Yes" : "No";
      section.append(element("h2", card.battle_name), paragraph(card.date_label));
      section.append(paragraph("Your answer · " + call.letter), paragraph("What happened · " + card.answer + ". " + card.decision));
      section.append(paragraph(card.hindsight.question + " · You said " + yesNo(call.hindsight) + " · Answer: " + yesNo(card.hindsight.answer)));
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
