// Progression Loops: a progression goes round to a beat, then moves to
// another key, for as long as you like. Names can be hidden so it's played
// from memory.

import { PROGRESSIONS, KEY_ORDERS, SHOW_CHOICES, progressionById, chordsInKey, barCount, voiceLoop, nextLoopKey, keyName, shortKey, shownAs, beatForLoop, meterOf, newLoop } from './chord-loop.js?v=6.1';
import { keyboardSvg } from './keyboard.js?v=6.1';
import { createPlaybackContext } from './audio.js?v=6.1';
import { schedulePiano } from './piano-sound.js?v=6.1';
import { BEATS_FOR, scheduleDrums } from './drums.js?v=6.1';
import { scheduleBarClicks } from './rhythm-play.js?v=6.1';


export function initChordLoopView(d) {
  const { $, state } = d;
  state.loop = { ...newLoop(), ...state.loop };
  const S = () => state.loop;
  const prog = () => progressionById(S().id);
  const known = () => (S().known[S().id] ||= []);
  let run = null;
  let drawn = ''; // what the grid shows now, so it's only redrawn on a change

  // ----------------------------------------------------------- controls

  for (const group of [...new Set(PROGRESSIONS.map((p) => p.group))]) {
    const og = document.createElement('optgroup');
    og.label = group;
    for (const p of PROGRESSIONS) if (p.group === group) og.append(new Option(p.name, p.id));
    $('cl-prog').append(og);
  }
  for (const [v, label] of KEY_ORDERS) $('cl-order').add(new Option(label, v));
  for (const [v, label] of SHOW_CHOICES) $('cl-show').add(new Option(label, v));
  $('cl-drums').add(new Option('Match the music', 'auto'));
  for (const [v, b] of Object.entries(BEATS_FOR)) if (!b.meter) $('cl-drums').add(new Option(b.name, v));
  $('cl-drums').add(new Option('Off (click)', 'off'));
  const setting = (id, key, parse = (v) => v) => $(id).addEventListener('change', (e) => {
    S()[key] = e.target.type === 'checkbox' ? e.target.checked : parse(e.target.value);
    if (key === 'id') S().keyPc = prog().home || 0;
    d.save();
    sync();
  });
  setting('cl-prog', 'id');
  setting('cl-key', 'keyPc', Number);
  setting('cl-order', 'order');
  setting('cl-rounds', 'rounds', Number);
  setting('cl-show', 'show');
  setting('cl-sound', 'sound');
  setting('cl-keys', 'keys');
  setting('cl-drums', 'drums');
  const setBpm = (bpm) => {
    S().bpm = Math.max(30, Math.min(200, bpm));
    d.save();
    $('cl-bpm').textContent = String(S().bpm);
  };
  $('cl-slower').addEventListener('click', () => setBpm(S().bpm - 5));
  $('cl-faster').addEventListener('click', () => setBpm(S().bpm + 5));
  $('cl-start').addEventListener('click', start);
  $('cl-stop').addEventListener('click', stop);
  $('cl-next').addEventListener('click', () => {
    if (!run) return;
    run.skip = true;
    $('cl-status').textContent = 'New key after this time round.';
  });
  $('cl-peek').addEventListener('click', peek);
  $('cl-know').addEventListener('click', () => toggleKnown(run ? run.now?.key ?? S().keyPc : S().keyPc));
  window.addEventListener('keydown', (e) => {
    if ($('view-loops').hidden || !run || /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === ' ') peek();
    else if (e.key === 'ArrowUp') setBpm(S().bpm + 5);
    else if (e.key === 'ArrowDown') setBpm(S().bpm - 5);
    else if (e.key === 'ArrowRight') $('cl-next').click();
    else return;
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (run) (document.hidden ? run.ctx.suspend() : run.ctx.resume()).catch(() => {});
  });

  function peek() {
    if (run?.now) run.now.peek = true;
  }

  function toggleKnown(pc) {
    const list = known();
    if (list.includes(pc)) list.splice(list.indexOf(pc), 1);
    else list.push(pc);
    d.save();
    renderKnown(run?.now?.key ?? S().keyPc);
  }

  function sync() {
    const s = S();
    const p = prog();
    $('cl-prog').value = p.id;
    $('cl-key').replaceChildren(...Array.from({ length: 12 }, (_, pc) => new Option(keyName(p, pc), String(pc))));
    for (const [id, key] of [['cl-key', 'keyPc'], ['cl-order', 'order'], ['cl-rounds', 'rounds'], ['cl-show', 'show'], ['cl-sound', 'sound'], ['cl-drums', 'drums']]) $(id).value = String(s[key]);
    $('cl-order').closest('label').hidden = s.rounds === 0;
    $('cl-keys').checked = s.keys;
    $('cl-bpm').textContent = String(s.bpm);
    $('cl-about').textContent = p.about;
    $('cl-settings').hidden = !!run;
    $('cl-start').hidden = !!run;
    for (const id of ['cl-stop', 'cl-next', 'cl-peek']) $(id).hidden = !run;
    if (!run) {
      $('cl-title').textContent = keyName(p, s.keyPc);
      $('cl-round').textContent = '';
      grid(s.keyPc, 'names');
      mark(-1);
      showKeys(null);
      renderBeats(null);
      renderKnown(s.keyPc);
    }
  }

  // ------------------------------------------------------------ playing

  function start() {
    const ctx = createPlaybackContext();
    run = { ctx, key: S().keyPc, round: 0, fresh: true, nextStart: ctx.currentTime + 0.3, segments: [], now: null, skip: false };
    d.requestWakeLock();
    $('cl-status').textContent = '';
    sync();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    run.raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (!run) return;
    cancelAnimationFrame(run.raf);
    run.ctx.close().catch(() => {});
    run = null;
    d.releaseWakeLock();
    $('cl-status').textContent = '';
    sync();
  }

  /** Put one more time round on the clock. A new key gets a bar to get ready. */
  function schedule() {
    const { ctx } = run;
    const beat = 60 / S().bpm;
    const p = prog();
    const chords = chordsInKey(p, run.key);
    const voices = voiceLoop(chords);
    const t = run.nextStart;
    const meter = meterOf(p);
    const METER = { bpb: meter, click: 1 };
    const start = t + (run.fresh ? meter * beat : 0);
    if (run.fresh) scheduleBarClicks(ctx, METER, t, beat, 1, 1);
    const { drums } = S();
    if (drums === 'off') scheduleBarClicks(ctx, METER, start, beat, barCount(p), 0.6);
    else scheduleDrums({ ctx, style: drums === 'auto' || meter !== 4 ? beatForLoop(p) : drums, start, beat, bars: barCount(p) });
    const { sound } = S();
    if (sound === 'both' || sound === 'bass' || (sound === 'first' && run.round === 0)) {
      chords.forEach((c, i) => {
        const at = start + c.beat * beat;
        const long = c.beats * beat * 0.95;
        schedulePiano(ctx, voices[i].bass, at, long, state.a4, 0.17);
        if (sound !== 'bass') for (const m of voices[i].right) schedulePiano(ctx, m, at, long, state.a4, 0.1);
      });
    }
    run.segments.push({ key: run.key, round: run.round, chords, voices, t, start, beat, bars: barCount(p), peek: false });
    run.nextStart = start + barCount(p) * meter * beat;
    run.fresh = false;
    run.round++;
  }

  /** Decide, just before a time round ends, whether the next is in a new key. */
  function advance() {
    if (!run.segments.length) return;
    const { rounds } = S();
    if (!run.skip && !(rounds && run.round >= rounds)) return;
    run.key = nextLoopKey(run.key, S().order, known());
    run.round = 0;
    run.fresh = true;
    run.skip = false;
    $('cl-status').textContent = '';
  }

  function frame() {
    if (!run) return;
    run.raf = requestAnimationFrame(frame);
    const { ctx } = run;
    if (run.nextStart - ctx.currentTime < 0.35) {
      advance();
      schedule();
    }
    const now = ctx.currentTime - (ctx.outputLatency || 0);
    while (run.segments.length > 1 && now >= run.segments[1].t) run.segments.shift();
    const seg = run.segments[0];
    if (seg !== run.now) {
      run.now = seg;
      $('cl-title').textContent = keyName(prog(), seg.key);
      renderKnown(seg.key);
    }
    const pos = (now - seg.start) / seg.beat;
    const counting = pos < 0;
    $('cl-round').textContent = counting ? 'Get ready…' : S().rounds ? `Time ${seg.round + 1} of ${Math.max(S().rounds, seg.round + 1)}` : `Time ${seg.round + 1}`;
    renderBeats(now < seg.t ? null : Math.floor(counting ? pos + meterOf(prog()) : pos) % meterOf(prog()), counting);
    const how = shownAs(S().show, seg.round, seg.peek);
    grid(seg.key, how);
    const at = counting ? 0 : seg.chords.findLastIndex((c) => c.beat <= pos + 1e-6);
    mark(counting ? -1 : at);
    showKeys(S().keys && how === 'names' ? seg : null, Math.max(0, at));
  }

  // ---------------------------------------------------------- rendering

  function grid(key, how) {
    const id = `${S().id}|${key}|${how}`;
    if (id === drawn) return;
    drawn = id;
    const chords = chordsInKey(prog(), key);
    $('cl-grid').replaceChildren(...Array.from({ length: barCount(prog()) }, (_, b) => {
      const bar = document.createElement('div');
      bar.className = 'cl-bar';
      chords.forEach((c, i) => {
        if (c.bar !== b) return;
        const el = document.createElement('div');
        el.className = 'cl-chord';
        el.dataset.i = i;
        el.innerHTML = '<b></b><span><i></i><sup></sup><i></i></span>';
        const big = el.querySelector('b');
        if (how === 'names') big.textContent = c.symbol;
        else if (how === 'hidden') big.textContent = '·';
        else big.innerHTML = `${c.number}<sup>${c.suffix}</sup>${c.over}`;
        if (how === 'names') {
          el.querySelector('i').textContent = c.number;
          el.querySelector('span sup').textContent = c.suffix;
          el.querySelector('i:last-child').textContent = c.over;
        }
        bar.append(el);
      });
      return bar;
    }));
  }

  const mark = (at) => {
    for (const el of $('cl-grid').querySelectorAll('.cl-chord')) el.classList.toggle('now', Number(el.dataset.i) === at);
  };

  let keysFor = null;
  function showKeys(seg, at = 0) {
    const chord = seg?.chords[at] || null;
    $('cl-keys-box').hidden = !S().keys;
    if (chord === keysFor && chord) return;
    keysFor = chord;
    $('cl-keyboard').innerHTML = chord ? keyboardSvg(seg.voices[at].right.map((midi) => ({ midi, label: chord.tones.find((t) => t.pc === midi % 12).name }))) : keyboardSvg([]);
    $('cl-hands').textContent = chord ? `${chord.symbol} · left hand plays ${chord.bass.name}` : run ? 'Press Peek to see the chords' : 'The keys for each chord show here as it plays';
  }

  function renderKnown(current) {
    const list = known();
    $('cl-known').replaceChildren(...Array.from({ length: 12 }, (_, i) => {
      const pc = (i * 5) % 12; // round the circle
      const b = document.createElement('button');
      b.className = `cl-key${list.includes(pc) ? ' known' : ''}${pc === current ? ' current' : ''}`;
      b.textContent = shortKey(prog(), pc);
      b.setAttribute('aria-pressed', String(list.includes(pc)));
      b.addEventListener('click', () => toggleKnown(pc));
      return b;
    }));
    $('cl-count').textContent = `${list.length} of 12`;
    $('cl-know').textContent = list.includes(current) ? `Untick ${shortKey(prog(), current)}` : `✓ I know it in ${shortKey(prog(), current)}`;
  }

  function renderBeats(current, counting = false) {
    const el = $('cl-beats');
    const meter = meterOf(prog());
    if (el.childElementCount !== meter) el.replaceChildren(...[1, 2, 3, 4].slice(0, meter).map((n) => Object.assign(document.createElement('span'), { textContent: String(n) })));
    [...el.children].forEach((c, i) => {
      c.classList.toggle('on', i === current);
      c.classList.toggle('count', counting && i === current);
    });
  }

  // For automated tests only (?debug in the URL).
  if (/[?&]debug\b/.test(location.search)) window.__loop = () => ({ run, loop: S() });

  return { enter: sync, leave: stop };
}
