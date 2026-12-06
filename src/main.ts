import './style.css';
import { CARDS_PER_DAY, cardsForDay, dayIndex, dayLabel, msToNextDay } from './daily';
import { historyNodes } from './history';
import type { Answer, Card, DayState } from './types';

const GAME_NAME = 'Yu-Gi-Know!';
const STORAGE_KEY = 'ygk:day';
const WELCOME_KEY = 'ygk:welcomed';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = {
  date: $('date'),
  play: $('play'),
  summary: $('summary'),
  status: $('status'),
  progress: $('progress'),
  card: $('card'),
  img: $<HTMLImageElement>('card-img'),
  cardWrap: document.querySelector('.card-wrap') as HTMLElement,
  stamp: $('card-stamp'),
  message: $('message'),
  btnAction: $<HTMLButtonElement>('btn-action'),
  score: $('score'),
  summaryGrid: $('summary-grid'),
  sharePreview: $('share-preview'),
  btnShare: $<HTMLButtonElement>('btn-share'),
  next: $('next'),
  info: $<HTMLDialogElement>('info'),
  welcome: $<HTMLDialogElement>('welcome'),
  zoom: $<HTMLDialogElement>('zoom'),
  zoomBox: $('zoom-box'),
  btnZoom: $<HTMLButtonElement>('btn-zoom'),
  btnInfo: $<HTMLButtonElement>('btn-info'),
};
const choiceBtns: [HTMLButtonElement, Answer][] = [
  [$('btn-ban'), 'ban'],
  [$('btn-lim'), 'lim'],
  [$('btn-free'), 'free'],
];

let day = 0;
let cards: Card[] = [];
let state: DayState;

// ---------- salvataggio ----------
function load(d: number): DayState {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as DayState | null;
    if (s && s.day === d) return s;
  } catch {
    /* storage non disponibile: si gioca senza salvataggio */
  }
  return { day: d, choices: Array(CARDS_PER_DAY).fill(null), current: 0, pending: null, revealed: false };
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignora */
  }
}

// ---------- logica ----------
const isCorrect = (i: number) => state.choices[i] === cards[i].answer;
const done = () => state.current >= CARDS_PER_DAY;
const score = () => state.choices.filter((_, i) => state.choices[i] && isCorrect(i)).length;

// ritoccare la scelta già fatta la toglie; null deseleziona
function select(choice: Answer | null) {
  if (state.revealed || done()) return;
  state.pending = choice !== null && state.pending === choice ? null : choice;
  save();
  render();
}

function action() {
  const advancing = state.revealed;
  if (state.revealed) {
    state.current++;
    state.pending = null;
    state.revealed = false;
  } else if (state.pending) {
    state.choices[state.current] = state.pending;
    state.revealed = true;
  }
  save();
  render();
  // il bottone appena premuto diventa un Conferma disattivato (o sparisce): il focus va avanti, non si perde
  if (advancing) (done() ? el.btnShare : choiceBtns[0][0]).focus({ preventScroll: true });
}

// ---------- testi ----------
const ANSWER_TEXT: Record<Answer, { title: string; body: string }> = {
  ban: { title: 'Bandita', body: 'Almeno una volta, in una lista TCG, non si poteva giocare.' },
  lim: { title: 'Limitata', body: 'Almeno una volta ridotta a 1 o 2 copie, ma mai bandita.' },
  free: { title: 'Mai toccata', body: 'Mai finita in nessuna lista: sempre giocabile in 3 copie.' },
};
// ---------- render ----------
function renderProgress() {
  let answered = 0, right = 0;
  el.progress.replaceChildren(
    ...cards.map((_, i) => {
      const dot = document.createElement('span');
      dot.className = 'pip';
      if (state.choices[i] !== null && (i < state.current || state.revealed)) {
        const ok = isCorrect(i);
        answered++;
        if (ok) right++;
        dot.classList.add(ok ? 'is-win' : 'is-lose');
      } else if (i === state.current) dot.classList.add('is-now');
      return dot;
    }),
  );
  el.progress.setAttribute('aria-label', `Carta ${Math.min(state.current + 1, CARDS_PER_DAY)} di ${CARDS_PER_DAY}. Risposte date: ${answered}, corrette: ${right}`);
}

function setMessage(title: string, body: string | Node[], result: 'win' | 'lose' | null = null, idle = false) {
  const strong = document.createElement('strong');
  strong.className = 'box-title';
  strong.textContent = title;
  el.message.className = result ? `box is-${result}` : idle ? 'box is-idle' : 'box';
  el.message.scrollTop = 0;
  if (typeof body === 'string') {
    const p = document.createElement('span');
    p.textContent = body;
    el.message.replaceChildren(strong, p);
  } else el.message.replaceChildren(strong, ...body);
}

/** Larghezza utile del box, per disegnare il grafico della storia alla misura giusta. */
function boxWidth() {
  const cs = getComputedStyle(el.message);
  return Math.floor(el.message.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
}

function renderCard() {
  const c = cards[state.current];
  if (el.img.dataset.id !== c.id) {
    el.card.classList.add('loading');
    el.img.onload = () => el.card.classList.remove('loading');
    el.img.dataset.id = c.id;
    el.img.src = c.img;
    el.img.alt = c.name;
    const next = cards[state.current + 1];
    if (next) new Image().src = next.img; // precarica la prossima
  }

  for (const [btn, a] of choiceBtns) {
    const on = state.pending === a || (state.revealed && state.choices[state.current] === a);
    btn.setAttribute('aria-pressed', String(on));
    btn.disabled = state.revealed;
    btn.classList.toggle('is-selected', on);
    btn.classList.toggle('is-dim', (state.pending !== null || state.revealed) && !on);
    // dopo la risposta, il cerchio giusto resta acceso anche se non era quello scelto
    btn.classList.toggle('is-answer', state.revealed && c.answer === a);
  }

  const shown = state.revealed;
  const ok = shown && isCorrect(state.current);
  el.cardWrap.classList.toggle('is-win', shown && ok);
  el.cardWrap.classList.toggle('is-lose', shown && !ok);
  el.stamp.textContent = shown ? (ok ? 'Giusto!' : 'Sbagliato!') : '';

  el.btnAction.removeAttribute('aria-label');
  if (shown) {
    const t = ANSWER_TEXT[c.answer];
    setMessage(ok ? `Giusto! ${t.title}` : `Sbagliato! Era ${t.title.toLowerCase()}`, historyNodes(c, boxWidth()), ok ? 'win' : 'lose');
    el.btnAction.className = 'action is-next';
    el.btnAction.textContent = state.current === CARDS_PER_DAY - 1 ? 'Mostra risultato' : 'Prossima carta';
    el.btnAction.disabled = false;
  } else {
    el.btnAction.className = 'action';
    el.btnAction.textContent = 'Conferma';
    if (state.pending) {
      const t = ANSWER_TEXT[state.pending];
      setMessage(t.title, t.body);
      el.btnAction.setAttribute('aria-label', `Conferma: ${t.title.toLowerCase()}`);
      el.btnAction.disabled = false;
    } else {
      setMessage('Fin dove è arrivata in banlist?', 'Conta il momento peggiore, in tutta la storia della carta.', null, true);
      el.btnAction.disabled = true;
    }
  }
}

function shareText() {
  const marks = cards.map((_, i) => (isCorrect(i) ? '🟩' : '🟥')).join(' ');
  return `${GAME_NAME} ${dayLabel(day)}\n${score()}/${CARDS_PER_DAY} ${marks}\n${location.origin}${location.pathname}`;
}

let countdown: number | undefined;
function renderSummary() {
  el.score.textContent = `Hai indovinato ${score()} ${score() === 1 ? 'carta' : 'carte'} su ${CARDS_PER_DAY}`;
  el.summaryGrid.replaceChildren(
    ...cards.map((_, i) => {
      const dot = document.createElement('span');
      dot.className = `pip ${isCorrect(i) ? 'is-win' : 'is-lose'}`;
      return dot;
    }),
  );
  el.summaryGrid.setAttribute('aria-label', 'Risultati: ' + cards.map((_, i) => (isCorrect(i) ? 'giusta' : 'sbagliata')).join(', '));
  el.sharePreview.textContent = shareText();
  const tick = () => {
    const ms = msToNextDay();
    if (ms <= 1000) return location.reload();
    const t = new Date(ms);
    const hh = String(Math.floor(ms / 3_600_000)).padStart(2, '0');
    el.next.textContent = `Nuove carte tra ${hh}:${String(t.getUTCMinutes()).padStart(2, '0')}:${String(t.getUTCSeconds()).padStart(2, '0')}`;
  };
  tick();
  clearInterval(countdown);
  countdown = window.setInterval(tick, 1000);
}

function render() {
  el.status.hidden = true;
  el.date.textContent = dayLabel(day);
  el.play.hidden = done();
  el.summary.hidden = !done();
  renderProgress();
  if (done()) renderSummary();
  else renderCard();
}

async function share() {
  const text = shareText();
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    flash('Copiato negli appunti!');
  } catch {
    flash('Copia non riuscita: seleziona il testo qui sopra');
  }
}
function flash(msg: string) {
  const old = el.btnShare.textContent;
  el.btnShare.textContent = msg;
  setTimeout(() => (el.btnShare.textContent = old), 2000);
}

// ---------- reset di test: solo in sviluppo (npm run dev), mai sul sito pubblicato ----------
// Cancella la partita di oggi e passa alla partita successiva della sequenza.
const TEST_KEY = 'ygk:test-offset';
function testOffset(): number {
  if (!import.meta.env.DEV) return 0;
  try {
    return Number(localStorage.getItem(TEST_KEY)) || 0;
  } catch {
    return 0;
  }
}
if (import.meta.env.DEV) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'link';
  btn.textContent = 'Nuova partita (test)';
  btn.addEventListener('click', () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(TEST_KEY, String(testOffset() + 1));
    } catch {
      /* ignora */
    }
    location.reload();
  });
  el.btnInfo.parentElement!.append(btn);
}

// ---------- avvio ----------
async function start() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}cards.json`);
    const all = (await res.json()) as Card[];
    day = dayIndex();
    cards = cardsForDay(all, day + testOffset());
    state = load(day);
    render();
  } catch (e) {
    el.status.textContent = 'Non è stato possibile caricare le carte. Riprova più tardi.';
    console.error(e);
  }
}

for (const [btn, a] of choiceBtns) btn.addEventListener('click', () => select(a));
el.btnAction.addEventListener('click', action);
// un tocco fuori dai bottoni deseleziona; carta, box, Conferma, footer e dialoghi no
document.addEventListener('click', (e) => {
  if (!state || state.revealed || !state.pending) return;
  if ((e.target as Element).closest('.controls, .foot, .card-wrap, dialog')) return;
  select(null);
});
el.btnShare.addEventListener('click', share);
// apre un pop-up con il focus sul pop-up stesso (non sul primo link, che apparirebbe incorniciato)
function openDialog(d: HTMLDialogElement) {
  d.showModal();
  d.focus();
}
el.btnInfo.addEventListener('click', () => openDialog(el.info));
// un tocco fuori dal pop-up (sullo sfondo scuro) lo chiude, come per lo zoom
for (const d of [el.info, el.welcome]) {
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
}
// il grafico della storia è disegnato alla larghezza del box: si ridisegna se cambia
let resizeFrame = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (state?.revealed && !done()) renderCard();
  });
});

// zoom: la carta com'è a schermo, ingrandita; un tocco ovunque chiude senza arrivare ai bottoni sotto
function openZoom() {
  const copy = el.cardWrap.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copy.querySelector('.card-zoom')?.remove();
  copy.querySelector('.card')?.classList.remove('loading');
  el.zoomBox.replaceChildren(copy);
  openDialog(el.zoom);
}
el.btnZoom.addEventListener('click', openZoom);
el.card.addEventListener('click', openZoom); // il testo delle carte è piccolo: lo zoom resta sempre disponibile
el.zoom.addEventListener('click', () => el.zoom.close());
el.zoom.addEventListener('close', () => el.zoomBox.replaceChildren());

// benvenuto: solo alla prima visita
el.welcome.addEventListener('close', () => {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* ignora */
  }
});
try {
  if (!localStorage.getItem(WELCOME_KEY)) openDialog(el.welcome);
} catch {
  /* senza localStorage niente benvenuto: meglio che mostrarlo a ogni visita */
}
// se la pagina resta aperta oltre mezzanotte, al ritorno si carica la partita nuova
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cards.length && dayIndex() !== day) location.reload();
});

start();

// Safari su iPhone applica lo stato :active (bottone premuto) solo se la pagina ascolta i tocchi
document.addEventListener('touchstart', () => {}, { passive: true });
