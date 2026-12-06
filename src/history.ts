// Storia della carta nelle liste TCG: grafico a gradini (0, 1, 2, 3 copie nel tempo)
// con in evidenza il periodo che decide la risposta, più una riga di sintesi.
import type { Answer, Card, ListStatus, Segment } from './types';

const LEVEL: Record<ListStatus, number> = { U: 3, S: 2, L: 1, F: 0 };
const NAME: Record<ListStatus, string> = { F: 'bandita', L: 'limitata', S: 'semi-limitata', U: 'libera' };
const WORD: Record<Answer, string> = { ban: 'Bandita', lim: 'Limitata', free: 'Mai toccata' };
const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const DAY_MS = 86_400_000;
const MIN_PX = 8; // un periodo decisivo non è mai più stretto di così
const LABEL_GAP = 8;
const ROW = 13; // altezza di una riga di etichette
const STEP = 11; // distanza tra i livelli 0, 1, 2, 3

const kind = (s: ListStatus): Answer => (s === 'F' ? 'ban' : s === 'U' ? 'free' : 'lim');
/** Data corta mm.yy, usata nel grafico e nella sintesi. */
const short = (iso: string | null) => (iso ? `${iso.slice(5, 7)}.${iso.slice(2, 4)}` : 'oggi');
const long = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const time = (iso: string | null) => (iso ? Date.parse(iso) : Date.now());

interface Period {
  kind: Answer;
  from: string;
  to: string | null;
}

/** Storia completa: dall'uscita a oggi, anche per le carte mai finite in lista. */
function segments(c: Card): Segment[] {
  const h = c.history;
  const release = c.release ?? h[0]?.from;
  if (!h.length) return [{ s: 'U', from: release!, to: null }];
  if (release && release < h[0].from) return [{ s: 'U', from: release, to: h[0].from }, ...h];
  return h;
}

/** Periodi consecutivi con la stessa risposta (limitata e semi-limitata insieme). */
function periods(segs: Segment[]): Period[] {
  const out: Period[] = [];
  for (const s of segs) {
    const k = kind(s.s);
    const last = out.at(-1);
    if (last && last.kind === k && last.to) last.to = s.to;
    else out.push({ kind: k, from: s.from, to: s.to });
  }
  return out;
}

/** Riga di sintesi, es. "Bandita 2 volte · oggi libera". */
function summary(c: Card, segs: Segment[], worst: Period[]): string {
  const start = segs[0].from;
  if (c.answer === 'free') return `Mai in nessuna lista · 3 copie dal ${short(start)}`;
  const w = WORD[c.answer];
  const now = `oggi ${NAME[segs.at(-1)!.s]}`;
  if (worst.length === 1) {
    const p = worst[0];
    const fromRelease = time(p.from) - time(start) <= 31 * DAY_MS;
    if (fromRelease) return p.to ? `${w} dall'uscita fino al ${short(p.to)} · ${now}` : `${w} dall'uscita a oggi`;
    return p.to ? `${w} dal ${short(p.from)} al ${short(p.to)} · ${now}` : `${w} dal ${short(p.from)} a oggi`;
  }
  const last = worst.at(-1)!;
  return `${w} ${worst.length} volte · ${last.to ? now : `l'ultima dal ${short(last.from)} a oggi`}`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(s: string): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return s.length * 6.2;
  measureCtx.font = `700 11px 'Open Sans', Arial, sans-serif`;
  return measureCtx.measureText(s).width;
}

interface Label {
  text: string;
  center: number;
  left: number;
  width: number;
  row: number;
}

/** Etichette dei periodi decisivi: centrate, spostate a destra se si urtano, su due righe solo se serve. */
function placeLabels(items: { text: string; center: number }[], x0: number, x1: number): Label[] {
  const place = (list: { text: string; center: number }[], row: number) => {
    let prevEnd = -Infinity;
    return list.map((it) => {
      const width = textWidth(it.text);
      const left = Math.min(Math.max(x0, it.center - width / 2, prevEnd + LABEL_GAP), x1 - width);
      prevEnd = left + width;
      return { ...it, left, width, row };
    });
  };
  const one = place(items, 0);
  const clash = one.some((l, i) => i > 0 && l.left < one[i - 1].left + one[i - 1].width + LABEL_GAP);
  if (!clash) return one;
  return [...place(items.filter((_, i) => i % 2 === 0), 0), ...place(items.filter((_, i) => i % 2 === 1), 1)];
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(Math.round(Number(v) * 10) / 10 || v));
  if (text !== undefined) n.textContent = text;
  return n;
}

/** Sintesi + grafico, larghi `width` pixel. */
export function historyNodes(c: Card, width: number): Node[] {
  const segs = segments(c);
  const all = periods(segs);
  const worst = all.filter((p) => p.kind === c.answer);

  const sub = document.createElement('span');
  sub.className = 'box-sub';
  sub.textContent = summary(c, segs, worst);

  const X0 = 16;
  const X1 = Math.max(X0 + 120, width - 2);
  const t0 = time(segs[0].from);
  const span = Math.max(DAY_MS, Date.now() - t0);
  const x = (iso: string | null) => X0 + ((X1 - X0) * (time(iso) - t0)) / span;

  // periodi decisivi: mai più stretti di MIN_PX (allargati verso il centro, o verso sinistra se arrivano a oggi)
  const cols = worst.map((p) => {
    let a = x(p.from);
    let b = x(p.to);
    if (b - a < MIN_PX) {
      if (!p.to || b > X1 - MIN_PX / 2) [a, b] = [X1 - MIN_PX, X1];
      else [a, b] = [(a + b) / 2 - MIN_PX / 2, (a + b) / 2 + MIN_PX / 2];
      if (a < X0) [a, b] = [X0, X0 + MIN_PX];
    }
    return { a, b, rawA: x(p.from), rawB: x(p.to), text: `${short(p.from)}–${short(p.to)}` };
  });
  // i gradini che cadono sul bordo di un periodo allargato si spostano con lui
  const snap = (px: number) => {
    for (const k of cols) {
      if (Math.abs(px - k.rawA) < 0.5) return k.a;
      if (Math.abs(px - k.rawB) < 0.5) return k.b;
    }
    return px;
  };
  const r = (n: number) => Math.round(n * 10) / 10;

  const labels = c.answer === 'free' ? [] : placeLabels(cols.map((k) => ({ text: k.text, center: (k.a + k.b) / 2 })), X0, X1);
  const rows = labels.length ? Math.max(...labels.map((l) => l.row)) + 1 : 0;
  const top = rows * ROW + (rows ? 6 : 2);
  const y = (lv: number) => top + (3 - lv) * STEP;
  const yAxis = y(0) + 18;
  const height = yAxis + 3;

  const root = svg('svg', { class: `chart is-${c.answer}`, viewBox: `0 0 ${width} ${height}`, width, height, role: 'img' });
  root.setAttribute(
    'aria-label',
    'Storia nelle liste: ' + segs.map((s) => `${NAME[s.s]} da ${long(s.from)} ${s.to ? `a ${long(s.to)}` : 'a oggi'}`).join('; '),
  );

  for (const l of labels) root.append(svg('text', { class: 'lbl', x: l.left, y: 10 + l.row * ROW }, l.text));
  root.append(
    svg('rect', { class: 'band-lim', x: X0, y: y(2) - STEP / 2, width: X1 - X0, height: STEP * 2 }),
    svg('rect', { class: 'band-ban', x: X0, y: y(0) - STEP / 2, width: X1 - X0, height: STEP }),
  );
  for (const lv of [3, 2, 1, 0]) {
    root.append(
      svg('line', { class: 'grid', x1: X0, x2: X1, y1: y(lv), y2: y(lv) }),
      svg('text', { class: 'lv', x: X0 - 5, y: y(lv) + 4, 'text-anchor': 'end' }, String(lv)),
    );
  }
  if (c.answer !== 'free') {
    for (const k of cols) root.append(svg('rect', { class: 'col', x: k.a, y: top - 3, width: k.b - k.a, height: y(0) + STEP / 2 - top + 3 }));
  }

  // linea a gradini
  let d = `M${X0},${y(LEVEL[segs[0].s])}`;
  for (const s of segs) d += ` V${y(LEVEL[s.s])} H${r(Math.min(snap(x(s.to)), X1))}`;
  root.append(svg('path', { class: 'step', d }));
  // tratto spesso sui periodi decisivi: segue i gradini al loro interno (es. semi-limitata → limitata)
  const hl = cols.map((k, i) => {
    const p = worst[i];
    const inside = segs.filter((s) => s.from >= p.from && (!p.to || s.from <= p.to));
    return inside
      .map((s, j) => {
        const a = j === 0 ? k.a : snap(x(s.from));
        const b = j === inside.length - 1 ? k.b : snap(x(s.to));
        return `${j === 0 ? `M${r(a)},` : 'V'}${y(LEVEL[s.s])} H${r(b)}`;
      })
      .join(' ');
  });
  root.append(svg('path', { class: 'hl', d: hl.join(' ') }));

  // sotto: uscita e oggi; l'uscita sparisce se ripete l'inizio della prima etichetta
  const startText = short(segs[0].from);
  if (!(labels.length && cols[0].text.startsWith(startText))) root.append(svg('text', { class: 'axis', x: X0, y: yAxis }, startText));
  root.append(svg('text', { class: 'axis', x: X1, y: yAxis, 'text-anchor': 'end' }, 'oggi'));

  return [sub, root];
}
