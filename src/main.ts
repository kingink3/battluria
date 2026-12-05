import { cards, includesDrafts } from "virtual:battluria-content";
import { mechanicNames, type CommanderCard, type HostCard, type Letter } from "./cards";
import { drawSurvival, groupCards, planRun, type Draw } from "./deck";
import { button, element, list, number, paragraph } from "./dom";
import { loadProgress, newProgress, recordAnswer, saveProgress, type Progress } from "./progress";
import { scoreCentury, scoreCommander, scoreHost } from "./scoring";
import {
  allCredits, battleCollection, battleEntry, eraGain, question, records, reveal, timeline, type Guess,
} from "./views";
import "./style.css";

type Mode = "Run" | "Last Stand";
interface Session {
  mode: Mode;
  queue: Draw[];
  rounds: number;
  survived: number;
  correct: number;
  lives: number;
  points: number;
  unlocked: string[];
  marksBefore: Progress["marks"];
}

const root = document.querySelector<HTMLDivElement>("#app")!;
const deck = groupCards(cards);
const battles = [...new Map(cards.filter(card => card.mechanic === "cc").map(card => [card.battle_id, card])).values()];
battles.sort((left, right) => left.century - right.century);
const facts = deck.ch as HostCard[];
let progress = loadProgress();

function screen(title: string, children: HTMLElement[], homeScreen = false): void {
  const header = element("header", undefined, "site-header");
  if (!homeScreen) header.append(button("Home", home, "quiet"));
  const main = element("main");
  main.id = "main";
  const heading = element("h1", title, homeScreen ? "logo" : undefined);
  heading.tabIndex = -1;
  main.append(heading, ...children);
  const footer = element("footer");
  footer.append(button("Sources & licences", credits, "quiet"));
  root.replaceChildren(header, main, footer);
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function home(): void {
  const actions = element("div", undefined, "home-actions");
  const run = button("Run", () => start("Run"), "primary");
  const survival = button("Last Stand", () => start("Last Stand"), "primary");
  run.disabled = !deck.cc.length || !deck.ch.length || !deck.wc.length;
  survival.disabled = !cards.some(card => card.difficulty === 1);
  actions.append(run, survival, button("Codex of Battles", codex), button("Settings", settings));

  const content: HTMLElement[] = [paragraph("A solo history game about warfare from the 12th to the 19th century."), actions];
  if (includesDrafts && cards.some(card => card.status === "draft")) content.push(paragraph("Preview edition · includes draft cards."));
  if (!cards.length) content.push(paragraph("No checked cards are available in this edition."));
  else if (run.disabled) content.push(paragraph("Run needs cards for all three mechanics."));
  if (cards.length && survival.disabled) content.push(paragraph("Last Stand needs difficulty 1 cards."));
  content.push(timeline(progress.marks), records(progress));
  screen("Historia of Battluria", content, true);
}

function start(mode: Mode): void {
  const queue = mode === "Run" ? planRun(deck, progress) : [];
  if (!queue) {
    screen(mode, [paragraph("The available cards cannot make a 10-card Run without repeating a battle in consecutive turns.")]);
    return;
  }
  next({
    mode, queue, rounds: 0, survived: 0, correct: 0, lives: 3, points: 0,
    unlocked: [], marksBefore: { ...progress.marks },
  });
}

function status(session: Session, cardNumber: number): HTMLElement {
  const survival = session.mode === "Last Stand";
  const line = element("div", undefined, "round-status");
  line.append(paragraph(session.mode + " · Card " + cardNumber + (survival ? "" : " / 10")));
  if (survival) line.append(paragraph("Lives · " + session.lives + " / 3"));
  line.append(paragraph("Points · " + number.format(session.points)));
  return line;
}

function next(session: Session): void {
  const position = session.rounds + 1;
  const draw = session.mode === "Run" ? session.queue[session.rounds] : drawSurvival(deck, progress, position);
  if (!draw) {
    summary(session, true);
    return;
  }
  progress.seen = draw.state.seen;
  progress.lastBattle = draw.state.lastBattle;
  saveProgress(progress);

  const panel = question(draw.card, guess => answer(session, draw, guess));
  screen(mechanicNames[draw.card.mechanic], [status(session, position), panel]);
}

function answer(session: Session, draw: Draw, guess: Guess): void {
  const card = draw.card;
  let points: number;
  switch (card.mechanic) {
    case "cc": points = scoreCommander(guess as Letter, card.answer); break;
    case "ch": points = scoreHost(Number(guess), card); break;
    case "wc": points = scoreCentury(Number(guess), card.year_low, card.year_high); break;
  }

  const result = recordAnswer(progress, card, points);
  session.rounds++;
  session.points += points;
  if (result.correct) session.correct++;
  if (result.unlocked && card.mechanic === "cc") session.unlocked.push(card.battle_name);

  const survival = session.mode === "Last Stand";
  if (survival && !result.correct) session.lives--;
  if (survival && session.lives > 0) session.survived++;

  const complete = survival ? session.lives === 0 : session.rounds === session.queue.length;
  if (complete) {
    if (survival) progress.bestSurvival = Math.max(progress.bestSurvival, session.survived);
    else progress.bestRun = Math.max(progress.bestRun, session.points);
  }
  saveProgress(progress);

  const panel = reveal(card, guess, points, result.correct);
  const action = complete ? button("See results", () => summary(session), "primary")
    : button("Next card", () => next(session), "primary");
  screen(mechanicNames[card.mechanic], [status(session, session.rounds), panel, action]);
}

function summary(session: Session, depleted = false): void {
  const panel = element("section", undefined, "panel");
  const survival = session.mode === "Last Stand";
  if (survival) {
    panel.append(paragraph("Cards survived · " + number.format(session.survived), "result"));
    panel.append(paragraph("Total points · " + number.format(session.points)));
    panel.append(paragraph("Best Last Stand · " + number.format(progress.bestSurvival)));
  } else {
    panel.append(paragraph("Run score · " + number.format(session.points) + " / 1,000", "result"));
    panel.append(paragraph("Best Run · " + number.format(progress.bestRun)));
    panel.append(paragraph("Correct answers · " + session.correct + " / " + session.rounds));
  }
  if (depleted) panel.append(paragraph("No eligible card can follow the last battle in this edition."));
  panel.append(element("h2", "New battles"), session.unlocked.length ? list(session.unlocked) : paragraph("None this session."));
  const gain = eraGain(session.marksBefore, progress.marks);
  panel.append(element("h2", "Era progress"), gain.length ? list(gain) : paragraph("No new marks."));
  screen(session.mode + (depleted ? " ended" : " complete"), [
    panel, button("Play again", () => start(session.mode), "primary"),
  ]);
}

function codex(): void {
  screen("Codex of Battles", [battleCollection(battles, progress, openBattle)]);
}

function openBattle(card: CommanderCard): void {
  screen(card.battle_name, [button("Back to Codex", codex), battleEntry(card, facts, progress)]);
}

function credits(): void {
  screen("Sources & licences", [allCredits(cards)]);
}

function settings(): void {
  const section = element("section", undefined, "panel");
  section.append(element("h2", "About"), paragraph("Historia of Battluria stores records and collections in this browser."));
  section.append(button("Sources & licences", credits));
  const reset = element("section", undefined, "panel");
  reset.append(element("h2", "Progress"));
  const beginReset = button("Reset progress", () => {
    dialog.showModal();
  });
  reset.append(beginReset);

  const dialog = element("dialog");
  dialog.setAttribute("aria-labelledby", "reset-title");
  const title = element("h2", "Reset progress?");
  title.id = "reset-title";
  const cancel = button("Cancel", () => dialog.close());
  cancel.autofocus = true;
  const confirm = button("Reset progress now", () => {
    progress = newProgress();
    saveProgress(progress);
    dialog.close();
    home();
  }, "primary");
  const actions = element("div", undefined, "dialog-actions");
  actions.append(cancel, confirm);
  dialog.append(title, paragraph("This clears your records, battle collection and timeline marks."), actions);
  reset.append(dialog);
  screen("Settings", [section, reset]);
}

home();
