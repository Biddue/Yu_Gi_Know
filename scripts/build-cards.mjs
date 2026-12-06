// Costruisce public/cards.json: le carte del gioco, già nell'ordine delle partite (5 al giorno).
// Risposta = il punto peggiore raggiunto in tutte le liste TCG:
//   ban  = bandita almeno una volta
//   lim  = limitata o semi-limitata almeno una volta, mai bandita
//   free = mai in lista (solo le carte scelte in data/unlimited-candidates.json)
// Per ogni carta c'è anche la storia nelle liste, da mostrare dopo la risposta.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { loadLists, normName } from './lists.mjs';
import { rng, shuffle } from './random.mjs';

const root = new URL('../', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, root)));
const lists = loadLists(new URL('data/raw/lists.json', root));
const cards = read('data/raw/cards.json');
const sets = read('data/raw/sets.json');
const free = read('data/unlimited-candidates.json');

const PER_DAY = 5;
const SEED = 'YuGiKnow-v1';

const byName = new Map(cards.map(c => [c.name.toLowerCase(), c]));
const setDate = new Map(sets.map(s => [s.set_name, s.tcg_date]));
const firstRelease = c => (c.card_sets ?? []).map(s => setDate.get(s.set_name)).filter(Boolean).sort()[0] ?? null;

// tutte le carte comparse almeno una volta in una lista
const listed = new Set();
for (const l of lists) for (const n of l.status.keys()) listed.add(n);
const missing = [...listed].filter(n => !byName.has(n));
if (missing.length) throw new Error(`nomi delle liste non trovati in YGOPRODeck: ${missing.join(', ')}`);

/** Storia della carta: periodi consecutivi con lo stesso stato ('F','L','S','U' = libera). */
function history(key, release) {
  const segs = [];
  for (const l of lists) {
    const s = l.status.get(key) ?? 'U';
    // prima dell'uscita TCG la carta conta solo se era già in lista
    if (release && l.end && l.end < release && s === 'U') continue;
    const last = segs.at(-1);
    if (last && last.s === s) last.to = l.end;
    else segs.push({ s, from: l.start, to: l.end });
  }
  // il primo periodo "libera" parte dall'uscita della carta, non dall'inizio della lista
  if (segs[0]?.s === 'U' && release && release > segs[0].from) segs[0].from = release;
  return segs;
}

const out = [];
const add = (c, answer) => {
  const release = firstRelease(c);
  const key = c.name.toLowerCase();
  const segs = answer === 'free' ? [] : history(key, release);
  out.push({ id: String(c.id), name: c.name, img: `cards/${c.id}.webp`, answer, release, history: segs });
};
for (const n of listed) {
  const c = byName.get(n);
  const worst = lists.some(l => l.status.get(n) === 'F') ? 'ban' : 'lim';
  add(c, worst);
}
for (const f of free) {
  if (listed.has(normName(f.name))) throw new Error(`${f.name} è in una lista ma è tra le carte libere`);
  add(byName.get(f.name.toLowerCase()), 'free');
}

// immagini: devono essere già state scaricate (scripts/fetch-images.mjs)
const noImg = out.filter(c => !existsSync(new URL(`public/${c.img}`, root)));
if (noImg.length) console.warn(`ATTENZIONE: ${noImg.length} carte senza immagine (lancia scripts/fetch-images.mjs)`);

// Ordine delle partite: ogni giorno almeno una carta per risposta; le altre due posizioni
// pescate in proporzione a quante carte restano di ciascun tipo, così i tre gruppi finiscono insieme.
const rand = rng(SEED);
const pools = {};
for (const a of ['ban', 'lim', 'free']) pools[a] = shuffle(out.filter(c => c.answer === a), rand);
const order = [];
while (Object.values(pools).every(p => p.length >= 1) && Object.values(pools).reduce((s, p) => s + p.length, 0) >= PER_DAY) {
  const day = ['ban', 'lim', 'free'].map(a => pools[a].pop());
  while (day.length < PER_DAY) {
    const left = Object.entries(pools).filter(([, p]) => p.length);
    const tot = left.reduce((s, [, p]) => s + p.length, 0);
    let r = rand() * tot;
    const [a] = left.find(([, p]) => (r -= p.length) < 0) ?? left.at(-1);
    day.push(pools[a].pop());
  }
  order.push(...shuffle(day, rand));
}
const leftover = Object.values(pools).flat();
order.push(...shuffle(leftover, rand)); // eventuali avanzi in coda (giorni senza garanzia di mix)

writeFileSync(new URL('public/cards.json', root), JSON.stringify(order) + '\n');

const count = a => out.filter(c => c.answer === a).length;
console.log(`carte: ${out.length} (bandite ${count('ban')}, limitate ${count('lim')}, libere ${count('free')})`);
console.log(`partite complete con tutte e tre le risposte: ${Math.floor((order.length - leftover.length) / PER_DAY)}; avanzi: ${leftover.length}`);
