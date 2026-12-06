// Lettura delle Forbidden & Limited List TCG scaricate da Yugipedia (data/raw/lists.json).
import { readFileSync } from 'node:fs';

// nomi scritti in modo diverso tra Yugipedia e YGOPRODeck
export const NAME_FIX = {
  'morphing jar 2': 'morphing jar #2',
  'maliss p dormouse': 'maliss <p> dormouse',
  'maliss p white rabbit': 'maliss <p> white rabbit',
  'maliss q white binder': 'maliss <q> white binder',
};
export const normName = n => { const k = n.trim().toLowerCase(); return NAME_FIX[k] ?? k; };

const iso = s => {
  const d = new Date(`${s.trim().replace(/\.$/, '')} UTC`);
  if (isNaN(d)) throw new Error(`data non valida: ${s}`);
  return d.toISOString().slice(0, 10);
};

const STATUS = { forbidden: 'F', limited: 'L', semi_limited: 'S' };

/** Liste in ordine cronologico: { title, start, end|null, status: Map(nome normalizzato → 'F'|'L'|'S') } */
export function loadLists(file) {
  const raw = JSON.parse(readFileSync(file));
  const lists = Object.entries(raw).map(([title, wt]) => {
    const tpl = wt.match(/\{\{Limitation list([\s\S]*?)\n\}\}/)[1];
    const field = k => { const m = tpl.match(new RegExp(`\\|[ \\t]*${k}[ \\t]*=[ \\t]*([^\\n]*)`)); return m ? m[1].trim() : ''; };
    const status = new Map();
    for (const [k, s] of Object.entries(STATUS)) {
      const m = tpl.match(new RegExp(`\\|\\s*${k}\\s*=\\s*\\n([\\s\\S]*?)(?=\\n\\|\\s*\\w+\\s*=|$)`));
      for (const line of (m ? m[1] : '').split('\n')) {
        const n = line.split('//')[0].trim();
        if (n) status.set(normName(n), s);
      }
    }
    return { title, start: iso(field('start_date')), end: field('end_date') ? iso(field('end_date')) : null, status };
  });
  return lists.sort((a, b) => a.start.localeCompare(b.start));
}
