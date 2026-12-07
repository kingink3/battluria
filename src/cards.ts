export const mechanics = ["cc", "ch", "wc"] as const;
export const centuries = [12, 13, 14, 15, 16, 17, 18, 19] as const;

export type Mechanic = typeof mechanics[number];
export type Century = typeof centuries[number];
export type Letter = "A" | "B" | "C";
export type YesNo = "yes" | "no";
export type Source = { title: string; url: string | null };

interface CardBase {
  id: string;
  battle_id: string | null;
  century: Century;
  difficulty: 1 | 2 | 3;
  sources: Source[];
  status: "draft" | "checked";
}

export interface CommanderCard extends CardBase {
  mechanic: "cc";
  battle_id: string;
  eyebrow: string;
  situation: string;
  options: Record<Letter, string>;
  answer: Letter;
  /** Second step, asked after the decision is revealed and before the outcome. */
  hindsight: { question: string; answer: YesNo };
  battle_name: string;
  date_label: string;
  decision: string;
  outcome: string;
  illustration: string | null;
  illustration_licence?: string;
  place?: string;
  sides?: string[];
  commanders?: string[];
}

export type HostAnswer = { value: number } | { low: number; high: number };

export type HostCard = CardBase & HostAnswer & {
  mechanic: "ch";
  question: string;
  unit: string;
  context: string;
};

export interface CenturyCard extends CardBase {
  mechanic: "wc";
  object_type: string;
  image: string;
  title: string;
  museum: string | null;
  object_url: string | null;
  date_label: string;
  year_low: number;
  year_high: number;
  licence: string;
  placeholder?: true;
}

export type Card = CommanderCard | HostCard | CenturyCard;

export const mechanicNames: Record<Mechanic, string> = {
  cc: "Commander’s Call",
  ch: "Count the Host",
  wc: "Which Century?",
};
