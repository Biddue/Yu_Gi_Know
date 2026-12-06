// Estrazione giornaliera: stessa per tutti, cambia a mezzanotte italiana.
// cards.json è già diviso in partite bilanciate da 5 carte (scripts/build-cards.mjs).
// Finito il primo giro, le stesse partite tornano in un ordine nuovo: il bilanciamento resta.
// @ts-ignore – modulo JS condiviso con gli script dati
import { rng, shuffle } from '../scripts/random.mjs';
import type { Card } from './types';

export const CARDS_PER_DAY = 5;
// Primo giorno di gioco (partita #1).
export const EPOCH = '2026-12-06';
const TZ = 'Europe/Rome';

function romeDate(now: Date): string {
  // en-CA formatta come YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function utcDays(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Indice del giorno (0 = EPOCH) secondo il calendario italiano. */
export function dayIndex(now = new Date()): number {
  return Math.max(0, utcDays(romeDate(now)) - utcDays(EPOCH));
}

/** Millisecondi alla prossima mezzanotte italiana. */
export function msToNextDay(now = new Date()): number {
  const today = dayIndex(now);
  // cerca il primo istante in cui cambia il giorno (gestisce l'ora legale senza calcoli sul fuso)
  let lo = now.getTime();
  let hi = lo + 26 * 3_600_000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayIndex(new Date(mid)) > today) hi = mid;
    else lo = mid;
  }
  return hi - now.getTime();
}

/** Le carte del giorno: la partita N del giro in corso. */
export function cardsForDay(cards: Card[], day: number): Card[] {
  const games = Math.floor(cards.length / CARDS_PER_DAY); // le carte avanzate in coda non bastano per una partita
  const cycle = Math.floor(day / games);
  const order = Array.from({ length: games }, (_, i) => i);
  const seq = cycle === 0 ? order : (shuffle(order, rng(`YuGiKnow-cycle-${cycle}`)) as number[]);
  const g = seq[day % games];
  return cards.slice(g * CARDS_PER_DAY, (g + 1) * CARDS_PER_DAY);
}

/** Data della partita del giorno N, nel formato gg/mm/aaaa. */
export function dayLabel(day: number): string {
  const d = new Date((utcDays(EPOCH) + day) * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
