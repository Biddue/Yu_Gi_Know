// Sceglie circa 300 carte mai finite in una Forbidden & Limited List TCG, da usare come risposte
// "giocabile in 3 copie". Criterio: popolarità su YGOPRODeck (visite alla pagina della carta),
// presa anno per anno di uscita TCG, così ogni periodo del gioco è rappresentato.
// Uscita: data/unlimited-candidates.json (da rivedere a mano) e LISTA-CARTE-LIBERE.md (leggibile).
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, root)));
const lists = read('data/raw/lists.json');
const cards = read('data/raw/cards.json');
const sets = read('data/raw/sets.json');
const staples = new Set(read('data/raw/staples.json').data.map(c => c.name));

const FIRST_YEAR = 2004;      // si giocano solo le liste da agosto 2004
const PER_YEAR = 13;          // carte per anno di uscita
const FIRST_BUCKET = 20;      // il gruppo 2004 contiene anche tutte le carte uscite dal 2002
const MAX_SAME_KIND = 7;      // per anno, al massimo 7 mostri (o 7 magie, o 7 trappole)

// nomi scritti in modo diverso tra Yugipedia e YGOPRODeck
const FIX = { 'morphing jar 2': 'morphing jar #2', 'maliss p dormouse': 'maliss <p> dormouse',
  'maliss p white rabbit': 'maliss <p> white rabbit', 'maliss q white binder': 'maliss <q> white binder' };

const everListed = new Set();
let lastStart = '';
for (const wt of Object.values(lists)) {
  const start = new Date(wt.match(/start_date\s*=\s*(.+)/)[1].trim().replace(/\.$/, '')).toISOString().slice(0, 10);
  if (start > lastStart) lastStart = start;
  for (const k of ['forbidden', 'limited', 'semi_limited']) {
    const m = wt.match(new RegExp(`\\|\\s*${k}\\s*=\\s*\\n([\\s\\S]*?)(?=\\n\\|\\s*\\w+\\s*=|\\n\\}\\})`));
    for (const line of (m ? m[1] : '').split('\n')) {
      const n = line.split('//')[0].trim().toLowerCase();
      if (n) everListed.add(FIX[n] ?? n);
    }
  }
}

const setDate = new Map(sets.map(s => [s.set_name, s.tcg_date]));
const firstRelease = c => (c.card_sets ?? []).map(s => setDate.get(s.set_name)).filter(Boolean).sort()[0];
const kind = c => c.type.includes('Spell') ? 'Magia' : c.type.includes('Trap') ? 'Trappola' : 'Mostro';

const byYear = new Map();
for (const c of cards) {
  const info = c.misc_info?.[0] ?? {};
  if (everListed.has(c.name.toLowerCase())) continue;
  if (!info.formats?.includes('TCG') || ['Token', 'Skill Card'].includes(c.type)) continue;
  const rel = firstRelease(c);
  if (!rel || rel > lastStart) continue; // deve essere uscita prima dell'ultima lista
  const year = Math.max(Number(rel.slice(0, 4)), FIRST_YEAR);
  if (!byYear.has(year)) byYear.set(year, []);
  byYear.get(year).push({ name: c.name, id: c.id, kind: kind(c), release: rel, views: info.views ?? 0, staple: staples.has(c.name) });
}

const picked = [];
for (const [year, pool] of [...byYear].sort((a, b) => a[0] - b[0])) {
  const quota = year === FIRST_YEAR ? FIRST_BUCKET : PER_YEAR;
  // prima le staple segnalate da YGOPRODeck, poi per visite
  pool.sort((a, b) => (b.staple - a.staple) || (b.views - a.views));
  const kinds = {}; const chosen = [];
  for (const c of pool) {
    if (chosen.length >= quota) break;
    if ((kinds[c.kind] ?? 0) >= MAX_SAME_KIND) continue;
    kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
    chosen.push({ ...c, year });
  }
  picked.push(...chosen);
}

writeFileSync(new URL('data/unlimited-candidates.json', root), JSON.stringify(picked, null, 1) + '\n');

const it = { Mostro: 'mostro', Magia: 'magia', Trappola: 'trappola' };
let md = `# Carte mai finite in banlist: lista da rivedere\n\n` +
  `${picked.length} carte, mai bandite, limitate o semi-limitate in nessuna lista TCG. ` +
  `Scelte per popolarità su YGOPRODeck, anno per anno di uscita TCG ` +
  `(${PER_YEAR} per anno; ${FIRST_BUCKET} nel gruppo 2004, che comprende anche le carte uscite dal 2002), ` +
  `con al massimo ${MAX_SAME_KIND} carte dello stesso tipo per anno. ★ = segnata come staple da YGOPRODeck.\n\n` +
  `Per togliere una carta basta dirmi il nome: ne metto un'altra dello stesso anno.\n`;
for (const year of [...new Set(picked.map(c => c.year))]) {
  md += `\n## ${year === FIRST_YEAR ? '2002–2004' : year}\n\n`;
  picked.filter(c => c.year === year).forEach((c, i) => {
    md += `${i + 1}. ${c.name}${c.staple ? ' ★' : ''} (${it[c.kind]})\n`;
  });
}
writeFileSync(new URL('LISTA-CARTE-LIBERE.md', root), md);

const tot = {}; picked.forEach(c => tot[c.kind] = (tot[c.kind] ?? 0) + 1);
console.log(`scelte ${picked.length} carte`, tot, `staple: ${picked.filter(c => c.staple).length}`);
