// Scarica i dati grezzi in data/raw (non committati):
// - wikitext di tutte le Forbidden & Limited List TCG (Advanced Format) da Yugipedia (CC BY-SA)
// - database carte e set da YGOPRODeck
import { mkdir, writeFile } from 'node:fs/promises';

const UA = 'YuGiKnow-fan-game-data/0.1';
const RAW = new URL('../data/raw/', import.meta.url);
const WIKI = 'https://yugipedia.com/api.php';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

await mkdir(RAW, { recursive: true });

const cat = await getJson(`${WIKI}?action=query&list=categorymembers&cmtitle=${encodeURIComponent('Category:TCG Advanced Format Forbidden & Limited Lists')}&cmlimit=500&format=json`);
const titles = cat.query.categorymembers.map(m => m.title);
const lists = {};
for (let i = 0; i < titles.length; i += 20) {
  const batch = titles.slice(i, i + 20);
  const q = await getJson(`${WIKI}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=${encodeURIComponent(batch.join('|'))}`);
  for (const p of Object.values(q.query.pages)) lists[p.title] = p.revisions[0].slots.main['*'];
  await sleep(1000); // gentili con il wiki
}
await writeFile(new URL('lists.json', RAW), JSON.stringify(lists, null, 1));
console.log(`liste scaricate: ${Object.keys(lists).length}`);

const cards = await getJson('https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes');
await writeFile(new URL('cards.json', RAW), JSON.stringify(cards.data));
console.log(`carte YGOPRODeck: ${cards.data.length}`);

// set con data di uscita TCG: la data della carta è quella del suo primo set (più affidabile di misc_info.tcg_date)
const sets = await getJson('https://db.ygoprodeck.com/api/v7/cardsets.php');
await writeFile(new URL('sets.json', RAW), JSON.stringify(sets));
console.log(`set: ${sets.length}`);
