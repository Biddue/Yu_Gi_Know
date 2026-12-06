/** Stato in una lista: F bandita, L limitata, S semi-limitata, U libera (3 copie). */
export type ListStatus = 'F' | 'L' | 'S' | 'U';

export interface Segment {
  s: ListStatus;
  from: string; // YYYY-MM-DD
  to: string | null; // null = ancora oggi
}

/** Risposta: il punto peggiore mai raggiunto nelle liste TCG. */
export type Answer = 'ban' | 'lim' | 'free';

export interface Card {
  id: string;
  name: string;
  img: string; // percorso relativo, es. cards/123.webp
  answer: Answer;
  release: string | null; // prima uscita TCG
  history: Segment[];
}

export interface DayState {
  day: number;
  choices: (Answer | null)[]; // scelta confermata per ogni carta
  current: number; // carta in corso (5 = finito)
  pending: Answer | null; // scelta selezionata ma non confermata
  revealed: boolean; // risposta della carta corrente già mostrata
}
