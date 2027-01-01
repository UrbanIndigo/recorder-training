// Hear the Chords: try moves side by side, guess the ones you hear, and
// imagine one before you hear it.

import { EAR_KEYS, EAR_LEVELS, DEGREES, chordIn, voiceChords, newEar, nextProgression, nextKey, shortest, markAnswer, learn, remember, movesTable, songFor } from './chord-ear.js?v=6.1';
import { createPlaybackContext } from './audio.js?v=6.1';
import { schedulePiano } from './piano-sound.js?v=6.1';

const CHORD_SECONDS = 1.2;
const MODES = { compare: 'Side by side', guess: 'Guess', imagine: 'Imagine it' };
const INTRO = {
  compare: 'Tap one chord, then another, and listen to the move between them. Then hear the same move in other keys.',
  guess: 'You hear home first, then where it goes. Tap the chords you heard.',
  imagine: 'Hear home, look at the next chord, and hear it in your head (or hum it). Then check.',
};

export function initChordEarView(d) {
  const { $, state } = d;
  state.chordEar = { ...newEar(), ...state.chordEar };
  const S = () => state.chordEar;
  let q = null; // { key, chords, answer: [], right: null, heard }
  let pair = []; // the last two chords tapped, side by side
  let ctx = null;
  let timers = [];

  for (const [id, name] of Object.entries(MODES)) {
    const b = Object.assign(document.createElement('button'), { className: 'tab', textContent: name, id: `ce-mode-${id}` });
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => {
      S().mode = id;
      d.save();
      open();
    });
    $('ce-modes').append(b);
  }
  for (const k of EAR_KEYS) $('ce-key').add(new Option(`${k} major`, k));
  for (const l of EAR_LEVELS) $('ce-level').add(new Option(`${l.id}. ${l.name}`, String(l.id)));
  const setting = (id, key, parse = (v) => v) => $(id).addEventListener('change', (e) => {
    S()[key] = parse(e.target.value);
    if (key === 'level') S().recent = [];
    d.save();
    open();
  });
  setting('ce-key', 'key');
  setting('ce-keys', 'keys');
  setting('ce-level', 'level', Number);
  setting('ce-length', 'length', Number);
  $('ce-start').addEventListener('click', next);
  $('ce-again').addEventListener('click', () => q && play(q.key, S().mode === 'imagine' && !q.heard ? [1] : q.chords));
  $('ce-undo').addEventListener('click', () => {
    q.answer.pop();
    renderQuestion();
  });
  $('ce-mine').addEventListener('click', () => play(q.key, [1, ...q.answer]));
  $('ce-hear').addEventListener('click', () => {
    q.heard = true;
    play(q.key, q.chords);
    renderQuestion();
  });
  $('ce-yes').addEventListener('click', () => imagined(true));
  $('ce-no').addEventListener('click', () => imagined(false));
  window.addEventListener('keydown', (e) => {
    if ($('view-chordear').hidden || /^(SELECT|INPUT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 6 && degrees().includes(n)) tap(n);
    else if (e.key === ' ' && q) $('ce-again').click();
    else if (e.key === 'Enter' && !$('ce-start').hidden) next();
    else return;
    e.preventDefault();
  });

  const degrees = () => (S().mode === 'compare' ? [1, 2, 3, 4, 5, 6] : EAR_LEVELS.find((l) => l.id === S().level).degrees);
  const currentKey = () => (S().mode === 'compare' ? S().key : q?.key || S().key);

  // -------------------------------------------------------------- sound

  function silence() {
    timers.forEach(clearTimeout);
    timers = [];
    ctx?.close().catch(() => {});
    ctx = null;
    for (const el of $('view-chordear').querySelectorAll('.playing')) el.classList.remove('playing');
  }

  /** Play chords in a row, lighting up the box for each. */
  function play(key, chords, { light = true } = {}) {
    silence();
    ctx = createPlaybackContext();
    const t0 = ctx.currentTime + 0.08;
    voiceChords(key, chords).forEach((notes, i) => {
      const last = i === chords.length - 1;
      notes.forEach((m, k) => schedulePiano(ctx, m, t0 + i * CHORD_SECONDS, CHORD_SECONDS * (last ? 1.8 : 1), state.a4, k ? 0.12 : 0.17));
      if (light) timers.push(setTimeout(() => {
        [...$('ce-slots').children].forEach((el, j) => el.classList.toggle('playing', j === i));
      }, 80 + i * CHORD_SECONDS * 1000));
    });
    timers.push(setTimeout(silence, (chords.length + 1.2) * CHORD_SECONDS * 1000));
  }

  // --------------------------------------------------------- questions

  function open() {
    silence();
    q = null;
    pair = [];
    const s = S();
    if (!MODES[s.mode]) s.mode = 'guess';
    s.length = Math.max(s.mode === 'guess' ? shortest(s.level) : 1, s.length);
    for (const id of Object.keys(MODES)) $(`ce-mode-${id}`).setAttribute('aria-selected', String(s.mode === id));
    $('ce-intro').textContent = INTRO[s.mode];
    $('ce-key').value = s.key;
    $('ce-keys').value = s.keys;
    $('ce-level').value = String(s.level);
    $('ce-length').value = String(s.length);
    $('ce-length').options[0].disabled = s.mode === 'guess' && shortest(s.level) > 1;
    const compare = s.mode === 'compare';
    for (const id of ['ce-keys', 'ce-level', 'ce-length']) $(id).closest('label').hidden = compare;
    $('ce-key').closest('label').hidden = !compare && s.keys === 'change';
    renderQuestion();
    renderMoves();
  }

  function next() {
    const last = q;
    const key = nextKey(S(), last?.key);
    q = { key, chords: nextProgression(S(), last?.chords), answer: [], right: null, heard: false };
    renderQuestion();
    play(key, S().mode === 'imagine' ? [1] : q.chords);
  }

  function tap(degree) {
    if (S().mode === 'compare') {
      pair = [...pair, degree].slice(-2);
      renderQuestion();
      play(S().key, [degree], { light: false });
      return;
    }
    if (S().mode !== 'guess' || !q || q.right) return;
    q.answer.push(degree);
    if (q.answer.length === q.chords.length - 1) {
      q.right = markAnswer(S(), q.chords, q.answer);
      d.save();
      renderMoves();
      play(q.key, q.chords);
    }
    renderQuestion();
  }

  /** Imagining is marked by the only one who heard it. */
  function imagined(ok) {
    q.chords.slice(1).forEach((to, i) => learn(S(), q.chords[i], to, ok));
    remember(S(), ok);
    d.save();
    renderMoves();
    next();
  }

  // --------------------------------------------------------- rendering

  const box = (key, degree, cls = '', under = '') => {
    const c = degree && chordIn(key, degree);
    const el = document.createElement('div');
    el.className = `ce-slot ${cls}`;
    el.innerHTML = '<b></b><span></span><small></small>';
    el.children[0].textContent = c ? c.name : '?';
    el.children[1].textContent = c ? (degree === 1 ? 'home' : c.number) : '';
    el.children[2].textContent = under;
    return el;
  };

  function renderQuestion() {
    const { mode } = S();
    const key = currentKey();
    const done = !!q?.right;
    let slots = [];
    if (mode === 'compare') slots = pair.map((x) => box(key, x));
    else if (q && mode === 'imagine') slots = q.chords.map((x) => box(key, x));
    else if (q) {
      slots = q.chords.map((x, i) => {
        if (i === 0) return box(key, 1);
        const mine = q.answer[i - 1];
        if (!done) return box(key, mine, mine ? '' : 'empty');
        return q.right[i - 1] ? box(key, x, 'right') : box(key, x, 'wrong', `you said ${chordIn(key, mine).name}`);
      });
    }
    $('ce-slots').replaceChildren(...slots);
    $('ce-buttons').replaceChildren(...(mode === 'imagine' ? [] : degrees()).map((x) => {
      const c = chordIn(key, x);
      const b = document.createElement('button');
      b.className = 'btn secondary ce-chord';
      b.innerHTML = '<b></b><span></span>';
      b.children[0].textContent = c.name;
      b.children[1].textContent = x === 1 ? 'home' : c.number;
      b.disabled = mode === 'guess' && (!q || done);
      b.addEventListener('click', () => {
        b.blur();
        tap(x);
      });
      return b;
    }));
    $('ce-start').hidden = mode === 'compare' || (!!q && !done);
    $('ce-start').textContent = q ? 'Next →' : '▶ Start';
    $('ce-again').hidden = !q;
    $('ce-again').textContent = mode === 'imagine' && !q?.heard ? '🔊 Hear home again' : '🔊 Hear it again';
    $('ce-undo').hidden = !(mode === 'guess' && q && !done && q.answer.length);
    $('ce-mine').hidden = !(done && q.right.includes(false));
    $('ce-hear').hidden = !(mode === 'imagine' && q && !q.heard);
    $('ce-yes').hidden = $('ce-no').hidden = !(mode === 'imagine' && q?.heard);
    $('ce-result').textContent = done ? (q.right.every(Boolean) ? 'Yes!' : q.right.includes(true) ? 'Nearly.' : 'Not this time.') + ladder() : '';
    renderAbout();
  }

  /** Suggest moving on, but leave it to the player. */
  function ladder() {
    const { recent, level } = S();
    if (recent.length < 10) return '';
    const n = recent.reduce((a, b) => a + b, 0);
    if (n >= 9 && level < EAR_LEVELS.length) return ` ${n} of your last 10 right: try the next set of chords, or a longer run.`;
    return '';
  }

  /** What to listen for in the move, and the same move elsewhere. */
  function renderAbout() {
    const { mode } = S();
    const key = currentKey();
    let move = null;
    if (mode === 'compare' && pair.length === 2 && pair[0] !== pair[1]) move = pair;
    else if (q?.right) {
      const miss = q.right.indexOf(false);
      const i = miss < 0 ? q.right.length - 1 : miss;
      move = [q.chords[i], q.chords[i + 1]];
    } else if (mode === 'imagine' && q?.heard) move = q.chords.slice(-2);
    $('ce-about').hidden = !move;
    if (!move) return;
    const [a, b] = move;
    const song = songFor(a, b);
    $('ce-move').textContent = `${chordIn(key, a).name} → ${chordIn(key, b).name}`;
    $('ce-feel').textContent = `${DEGREES[b].feel}${song ? ` You can hear this move in ${song}.` : ''}`;
    $('ce-same').replaceChildren(...['C', 'D', 'F', 'G', 'A'].filter((k) => k !== key).slice(0, 4).map((k) => {
      const btn = Object.assign(document.createElement('button'), { className: 'btn secondary small', textContent: `${chordIn(k, a).name} → ${chordIn(k, b).name}` });
      btn.addEventListener('click', () => play(k, [a, b], { light: false }));
      return btn;
    }));
  }

  function renderMoves() {
    const rows = movesTable(S()).slice(0, 8);
    $('ce-stats').hidden = !rows.length;
    $('ce-stats-body').replaceChildren(...rows.map((m) => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td></td><td class="num"></td>';
      tr.children[0].textContent = `${chordIn('C', m.from).number} → ${chordIn('C', m.to).number}`;
      tr.children[1].textContent = `${chordIn(S().key, m.from).name} → ${chordIn(S().key, m.to).name}`;
      tr.children[2].textContent = `${m.right} of ${m.tries}`;
      return tr;
    }));
  }

  // For automated tests only (?debug in the URL).
  if (/[?&]debug\b/.test(location.search)) window.__chordEar = () => ({ q, ear: S() });

  return { enter: open, leave: silence };
}
