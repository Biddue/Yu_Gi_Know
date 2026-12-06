// Scarica le immagini delle carte del gioco da YGOPRODeck e le converte in WebP in public/cards/.
// YGOPRODeck chiede di non linkare le immagini direttamente: vanno scaricate e ospitate sul sito.
// Salta quelle già presenti. Richiede cwebp.
import { readFileSync, existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadLists } from './lists.mjs';

const root = new URL('../', import.meta.url);
const UA = 'YuGiKnow-fan-game-data/0.1';
const cards = JSON.parse(readFileSync(new URL('data/raw/cards.json', root)));
const free = JSON.parse(readFileSync(new URL('data/unlimited-candidates.json', root)));
const lists = loadLists(new URL('data/raw/lists.json', root));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const wanted = new Set(free.map(f => f.name.toLowerCase()));
for (const l of lists) for (const n of l.status.keys()) wanted.add(n);

const outDir = new URL('public/cards/', root);
const tmpDir = new URL('data/raw/img/', root);
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

let done = 0, skipped = 0;
for (const c of cards) {
  if (!wanted.has(c.name.toLowerCase())) continue;
  const out = new URL(`${c.id}.webp`, outDir);
  if (existsSync(out)) { skipped++; continue; }
  const res = await fetch(c.card_images[0].image_url, { headers: { 'User-Agent': UA } });
  if (!res.ok) { console.warn(`${res.status} ${c.name}`); continue; }
  const jpg = new URL(`${c.id}.jpg`, tmpDir);
  writeFileSync(jpg, Buffer.from(await res.arrayBuffer()));
  execFileSync('cwebp', ['-quiet', '-q', '78', '-resize', '560', '0', jpg.pathname, '-o', out.pathname]);
  unlinkSync(jpg);
  done++;
  if (done % 100 === 0) console.log(`${done} immagini…`);
  await sleep(150); // sotto il limite di richieste di YGOPRODeck
}
console.log(`immagini nuove: ${done}, già presenti: ${skipped}`);
