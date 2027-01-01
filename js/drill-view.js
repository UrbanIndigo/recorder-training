// Chord Drill: a new chord every few seconds until you stop. The app can't
// hear the piano, so you play along, and press "That was hard" to save a
// chord for more practice.

import { SPEEDS, SPEED_UP_EVERY, DRILL_GROUPS, SEVENTH_CHOICES, INVERSION_CHOICES, newDrill, nextDrillChord, markHard, markFine, hardChords, chordKey, chordAbout } from './chord-drill.js?v=6.3';
import { CHORD_TYPES, voicing } from './chords.js?v=6.3';
import { keyboardSvg } from './keyboard.js?v=6.3';
import { createPlaybackContext } from './audio.js?v=6.3';
import { schedulePiano } from './piano-sound.js?v=6.3';

const GRACE = 700; // ms into a chord when "hard" still means the one before

export function initDrillView(d) {
  const { $, state } = d;
  state.drill = { ...newDrill(), ...state.drill };
  const S = () => state.drill;
  let run = null; // { chord, prev, elapsed, last, count, streak, shown, flagged, prevFlagged }
  let soundCtx = null;

  // ----------------------------------------------------------- controls

  for (const [group, types] of DRILL_GROUPS) {
    const set = document.createElement('fieldset');
    set.className = 'dr-types';
    set.innerHTML = `<legend>${group}</legend><div class="ch-inv">${types.map((t) => `<label class="toggle"><input type="checkbox" value="${t}"> ${CHORD_TYPES[t].name}</label>`).join('')}</div>`;
    $('dr-types').append(set);
  }
  for (const [v, label] of SEVENTH_CHOICES) $('dr-sevenths').add(new Option(label, v));
  for (const [v, label] of INVERSION_CHOICES) $('dr-inversions').add(new Option(label, v));
  $('dr-types').addEventListener('change', () => {
    const on = [...$('dr-types').querySelectorAll('input:checked')].map((c) => c.value);
    S().types = on.length ? on : ['major'];
    d.save();
    sync();
  });
  for (const [id, key] of [['dr-sevenths', 'sevenths'], ['dr-inversions', 'inversions'], ['dr-roots', 'roots'], ['dr-show', 'show'], ['dr-faster', 'faster'], ['dr-only', 'onlyHard'], ['dr-sound', 'sound']]) {
    $(id).addEventListener('change', (e) => {
      S()[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      d.save();
      sync();
    });
  }
  const setSpeed = (i) => {
    S().speed = Math.max(0, Math.min(SPEEDS.length - 1, i));
    if (run) run.streak = 0;
    d.save();
    sync();
  };
  $('dr-slower').addEventListener('click', () => setSpeed(S().speed - 1));
  $('dr-faster-btn').addEventListener('click', () => setSpeed(S().speed + 1));
  $('dr-start').addEventListener('click', start);
  $('dr-stop').addEventListener('click', stop);
  $('dr-hard').addEventListener('click', hard);
  $('dr-pause').addEventListener('click', pause);
  $('dr-skip').addEventListener('click', skip);
  $('dr-peek').addEventListener('click', () => run && !run.shown && reveal());
  // So that Space doesn't also press the button clicked last.
  for (const id of ['dr-start', 'dr-hard', 'dr-pause', 'dr-skip', 'dr-peek']) $(id).addEventListener('click', () => $(id).blur());
  window.addEventListener('keydown', (e) => {
    if ($('view-drill').hidden || !run || /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === ' ' || e.key === 'h') hard();
    else if (e.key === 'p') pause();
    else if (e.key === 'ArrowRight') skip();
    else if (e.key === 'k') $('dr-peek').click();
    else if (e.key === 'ArrowUp') setSpeed(S().speed + 1);
    else if (e.key === 'ArrowDown') setSpeed(S().speed - 1);
    else return;
    e.preventDefault();
  });

  function sync() {
    const s = S();
    for (const c of $('dr-types').querySelectorAll('input')) c.checked = s.types.includes(c.value);
    for (const [id, key] of [['dr-sevenths', 'sevenths'], ['dr-inversions', 'inversions'], ['dr-roots', 'roots'], ['dr-show', 'show']]) $(id).value = s[key];
    $('dr-faster').checked = s.faster;
    $('dr-only').checked = s.onlyHard;
    $('dr-sound').checked = s.sound;
    $('dr-speed').textContent = `Level ${s.speed + 1} · ${SPEEDS[s.speed]} s`;
    $('dr-slower').disabled = s.speed === 0;
    $('dr-faster-btn').disabled = s.speed === SPEEDS.length - 1;
    $('dr-settings').hidden = !!run;
    $('dr-card').hidden = !run;
    $('dr-start').hidden = !!run;
    $('dr-stop').hidden = !run;
    for (const id of ['dr-hard', 'dr-pause', 'dr-skip', 'dr-peek']) $(id).hidden = !run;
    $('dr-pause').textContent = run?.paused ? '▶ Carry on' : '⏸ Pause';
    $('dr-card').classList.toggle('paused', !!run?.paused);
    renderHard();
  }

  // ---------------------------------------------------------- drilling

  function start() {
    run = { chord: null, prev: null, elapsed: 0, last: performance.now(), count: 0, streak: 0, shown: false, flagged: false, prevFlagged: false, paused: false, auto: false };
    if (S().sound) soundCtx = createPlaybackContext();
    d.requestWakeLock();
    note('');
    next();
    sync();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    run.raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (!run) return;
    cancelAnimationFrame(run.raf);
    const n = run.count;
    run = null;
    soundCtx?.close().catch(() => {});
    soundCtx = null;
    d.releaseWakeLock();
    sync();
    note(`${n} chord${n === 1 ? '' : 's'} this time.`);
  }

  function pause() {
    if (!run) return;
    run.paused = !run.paused;
    note(run.paused ? 'Paused. Take your time: Skip goes to the next chord and stays paused.' : '');
    sync();
  }

  /**
   * On to the next chord early. It only counts towards learning a hard chord
   * if you were taking your time over it and didn't need to see the keys.
   */
  function skip() {
    if (!run) return;
    note('');
    next({ auto: false, fine: run.paused && !run.shown });
  }

  function next({ auto = true, fine = true } = {}) {
    run.auto = auto;
    if (run.chord) {
      run.count++;
      if (!run.flagged && fine) {
        if (markFine(S(), run.chord)) note(`${run.chord.symbol} is off your hard list: well learnt!`);
        run.streak++;
        if (S().faster && run.streak >= SPEED_UP_EVERY && S().speed < SPEEDS.length - 1) {
          setSpeed(S().speed + 1);
          note(`Speeding up: a chord every ${SPEEDS[S().speed]} seconds.`);
        }
      }
      d.save();
    }
    const recent = [run.prev, run.chord].filter(Boolean);
    run.prev = run.chord;
    run.prevFlagged = run.flagged;
    run.chord = nextDrillChord(S(), recent);
    run.elapsed = 0;
    run.shown = false;
    run.flagged = false;
    const c = run.chord;
    // As a chord chart has it (C/G); the long name comes with the answer.
    $('dr-name').textContent = c.symbol;
    $('dr-full').textContent = `${c.name}, ${c.inversionName}`;
    $('dr-about').textContent = chordAbout(c);
    $('dr-tag').hidden = !c.hard;
    $('dr-keys').innerHTML = keys(c);
    $('dr-notes').textContent = noteNames(c);
    $('dr-answer').classList.toggle('waiting', S().show !== 'now');
    $('dr-peek').disabled = false;
    if (S().show === 'now') reveal();
    renderHard();
  }

  function reveal() {
    run.shown = true;
    $('dr-peek').disabled = true;
    $('dr-answer').classList.remove('waiting');
    if (soundCtx) for (const m of voicing(run.chord)) schedulePiano(soundCtx, m, soundCtx.currentTime + 0.02, 1.6, state.a4);
  }

  function frame(now) {
    if (!run) return;
    run.raf = requestAnimationFrame(frame);
    // Time away (another tab, a locked phone) doesn't count.
    if (!run.paused) run.elapsed += Math.max(0, Math.min(250, now - run.last));
    run.last = now;
    const total = SPEEDS[S().speed] * 1000;
    if (!run.shown && S().show === 'half' && run.elapsed >= total / 2) reveal();
    $('dr-time').style.transform = `scaleX(${Math.max(0, 1 - run.elapsed / total)})`;
    if (run.elapsed >= total) next();
  }

  /** Save the chord as hard, and show it. Just after a change, it means the one before. */
  function hard() {
    if (!run) return;
    const before = run.prev && run.auto && !run.paused && run.elapsed < GRACE;
    const chord = before ? run.prev : run.chord;
    if (before ? run.prevFlagged : run.flagged) return;
    markHard(S(), chord);
    if (before) run.prevFlagged = true;
    else {
      run.flagged = true;
      if (!run.shown) reveal();
    }
    run.streak = 0;
    d.save();
    note(`Saved ${chord.symbol}: it'll come up more often.`);
    renderHard();
  }

  const note = (text) => ($('dr-status').textContent = text);

  function keys(chord) {
    const names = (m) => chord.tones.find((t) => t.pc === m % 12).name;
    return keyboardSvg(voicing(chord).map((m, i) => ({ midi: m, bass: i === 0, label: names(m) })));
  }
  const noteNames = (c) => [...c.tones.slice(c.inversion), ...c.tones.slice(0, c.inversion)].map((t) => t.name).join(' – ');

  // --------------------------------------------------------- hard list

  function renderHard() {
    const list = hardChords(S());
    $('dr-hard-count').textContent = list.length ? `(${list.length})` : '';
    $('dr-hard-empty').hidden = !!list.length;
    $('dr-only').disabled = !list.length;
    if (!list.length && S().onlyHard) {
      S().onlyHard = false;
      $('dr-only').checked = false;
    }
    if (run) return; // the pictures can wait until you stop
    $('dr-hard-list').replaceChildren(...list.map(({ key, chord }) => {
      const li = document.createElement('li');
      li.className = 'dr-item';
      const head = document.createElement('div');
      head.innerHTML = '<b></b> <span></span>';
      head.querySelector('b').textContent = chord.symbol;
      head.querySelector('span').textContent = `${chord.name}, ${chord.inversionName}: ${noteNames(chord)}`;
      const pic = document.createElement('div');
      pic.innerHTML = keys(chord);
      const gone = Object.assign(document.createElement('button'), { className: 'btn secondary small', textContent: 'I know it now' });
      gone.addEventListener('click', () => {
        delete S().hard[key];
        d.save();
        sync();
      });
      li.append(head, pic, gone);
      return li;
    }));
  }

  // For automated tests only (?debug in the URL).
  if (/[?&]debug\b/.test(location.search)) window.__drill = () => ({ run, drill: S(), key: run?.chord && chordKey(run.chord) });

  return {
    enter() {
      note('');
      sync();
    },
    leave: stop,
  };
}
