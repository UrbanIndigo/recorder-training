// Piano Sheet Music: two-handed music that never ends. The app can't hear
// a piano, so nothing is marked: it keeps the beat, scrolls the music, and
// you say when it's too hard or too easy.

import { GrandStaff, SYSTEM_HEIGHT } from './grandstaff.js?v=6.3';
import { pianoSection, stepDifficulty, handPosition, RIGHT_LEVELS, LEFT_LEVELS, STYLES, leftLevel, swings, swung, PASSES, SECTION_BARS, BEATS } from './piano.js?v=6.3';
import { KEYS } from './tune.js?v=6.3';
import { noteInfo } from './music.js?v=6.3';
import { createPlaybackContext } from './audio.js?v=6.3';
import { schedulePiano } from './piano-sound.js?v=6.3';
import { scheduleDrums, beatForPiano } from './drums.js?v=6.3';
import { scheduleBarClicks } from './rhythm-play.js?v=6.3';

const AHEAD = 3; // sections kept written out beyond the current one
const HARDER_EVERY = 4; // sections before "get harder as I go" steps up
const METER = { bpb: BEATS, click: 1 };
const PASS_TEXT = { right: 'Right hand alone', left: 'Left hand alone', both: 'Both hands' };

export function initPianoView(d) {
  const { $, state } = d;
  state.piano = { style: 'classical', key: 'C', right: 2, left: 2, range: 'five', bpm: 60, mode: 'straight', sound: 'click', harder: false, names: false, drums: true, ...state.piano };
  const P = () => state.piano;
  let sections = []; // { data, el, sheet, tag }
  let written = 0; // sections written, so a 12-bar blues comes round in order
  let sinceStep = 0; // sections written since the difficulty last changed
  let run = null;
  let shownY = 0;
  let size = 1; // scale of the music

  // ----------------------------------------------------------- controls

  for (const k of KEYS) $('pn-key').add(new Option(k.name, k.id));
  for (const l of RIGHT_LEVELS) $('pn-right').add(new Option(`${l.id}. ${l.name}`, String(l.id)));
  for (const [id, st] of Object.entries(STYLES)) $('pn-style').add(new Option(st.name, id));
  for (const l of LEFT_LEVELS) $('pn-left').add(new Option('', String(l.id)));

  const setting = (id, key, { parse = (v) => v, rewrite = true } = {}) => $(id).addEventListener('change', (e) => {
    P()[key] = e.target.type === 'checkbox' ? e.target.checked : parse(e.target.value);
    d.save();
    sync();
    if (rewrite) fresh();
  });
  setting('pn-style', 'style');
  setting('pn-key', 'key');
  setting('pn-right', 'right', { parse: Number });
  setting('pn-left', 'left', { parse: Number });
  setting('pn-range', 'range');
  setting('pn-sound', 'sound', { rewrite: false });
  setting('pn-harder', 'harder', { rewrite: false });
  setting('pn-drums', 'drums', { rewrite: false });
  setting('pn-names', 'names');
  for (const mode of ['straight', 'build']) $(`pn-mode-${mode}`).addEventListener('click', () => {
    P().mode = mode;
    d.save();
    sync();
    fresh();
  });
  const setBpm = (bpm) => {
    P().bpm = Math.max(30, Math.min(140, bpm));
    d.save();
    sync();
    if (run) note(`${P().bpm} bpm from the next line.`);
  };
  $('pn-slower').addEventListener('click', () => setBpm(P().bpm - 5));
  $('pn-faster').addEventListener('click', () => setBpm(P().bpm + 5));
  $('pn-easier').addEventListener('click', () => step(-1));
  $('pn-tougher').addEventListener('click', () => step(1));
  $('pn-start').addEventListener('click', start);
  $('pn-stop').addEventListener('click', () => {
    stop();
    fresh();
  });
  window.addEventListener('keydown', (e) => {
    if ($('view-piano').hidden || /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowDown' && run) step(-1);
    else if (e.key === 'ArrowUp' && run) step(1);
    else return;
    e.preventDefault();
  });
  window.addEventListener('resize', () => !$('view-piano').hidden && sections.forEach((s) => s.sheet.render()));
  // In the background the clock is paused, and carries on where it was.
  document.addEventListener('visibilitychange', () => {
    if (run) (document.hidden ? run.ctx.suspend() : run.ctx.resume()).catch(() => {});
  });

  function sync() {
    const p = P();
    if (!STYLES[p.style]) p.style = 'classical';
    const style = STYLES[p.style];
    for (const o of $('pn-left').options) o.textContent = `${o.value === '0' ? '' : `${o.value}. `}${leftLevel(p.style, Number(o.value)).name}`;
    for (const [id, key] of [['pn-style', 'style'], ['pn-key', 'key'], ['pn-right', 'right'], ['pn-left', 'left'], ['pn-range', 'range'], ['pn-sound', 'sound']]) $(id).value = String(p[key]);
    $('pn-harder').checked = p.harder;
    $('pn-names').checked = p.names;
    $('pn-drums').checked = p.drums;
    $('pn-bpm').textContent = String(p.bpm);
    for (const mode of ['straight', 'build']) $(`pn-mode-${mode}`).setAttribute('aria-selected', String(p.mode === mode));
    $('pn-mode-text').textContent = p.mode === 'build'
      ? 'Each four bars comes round four times: right hand, left hand, then both together twice. Then on to the next four.'
      : 'Keeps going for as long as you like. If you slip, skip to the next bar and join back in.';
    $('pn-right').options[5].textContent = `6. ${style.swing ? 'Syncopation' : RIGHT_LEVELS[5].name}`;
    const left = leftLevel(p.style, p.left);
    $('pn-style-text').textContent = swings(p.style, p.right, p.left) || !style.swing ? style.about : style.about.replace(/ Swing the eighths.*$/, ' Sixteenths are played even, so no swing at this level.');
    const at = handPosition(p.key);
    const name = (m) => noteInfo(m).label;
    $('pn-levels').textContent = `${style.name}${swings(p.style, p.right, p.left) ? ' (swing the eighths: long–short)' : style.swing ? ' (played straight, not swung)' : ''} · Left hand: ${left.name.toLowerCase()} · Right hand: ${rightName(p.right)}`;
    $('pn-tip').textContent = `${left.tip} Start with your right thumb on ${name(at.right)}${p.left && p.style === 'classical' ? ` and left little finger on ${name(at.left)}` : ''}.`;
    $('pn-start').hidden = !!run;
    $('pn-stop').hidden = !run;
    $('pn-settings').hidden = !!run;
  }

  // Swung styles have no sixteenths at level 6, just syncopation.
  const rightName = (id) => (id === 6 && STYLES[P().style].swing ? 'syncopation' : RIGHT_LEVELS[id - 1].name.toLowerCase());

  const note = (text) => ($('pn-status').textContent = text);

  /** Harder or easier, from the next line that hasn't started. */
  function step(dir) {
    const before = { right: P().right, left: P().left };
    const next = stepDifficulty(before, dir);
    if (next.right === before.right && next.left === before.left) {
      note(dir > 0 ? 'That’s the hardest level. Try a faster tempo.' : 'That’s the easiest two-handed level. Try a slower tempo.');
      return;
    }
    Object.assign(P(), next);
    sinceStep = 0;
    d.save();
    sync();
    if (!run) return fresh();
    // Leave the line being played, and the next if it's about to start.
    const cur = run.now ? sections.indexOf(run.now.section) : 0;
    const keep = Math.max(cur, ...run.segments.map((s) => sections.indexOf(s.section)));
    for (const s of sections.splice(keep + 1)) {
      s.el.remove();
      written--;
    }
    fill(keep);
    note(dir > 0 ? 'Harder from the next new line.' : 'Easier from the next new line.');
  }

  // ------------------------------------------------------------- music

  /** Write another four bars at the end. */
  function write() {
    let tag = '';
    if (run && P().harder && sinceStep >= HARDER_EVERY) {
      const next = stepDifficulty(P(), 1);
      if (next.left !== P().left) tag = `Left hand: ${leftLevel(P().style, next.left).name.toLowerCase()}`;
      else if (next.right !== P().right) tag = `Right hand: ${rightName(next.right)}`;
      Object.assign(P(), next);
      sinceStep = 0;
      d.save();
      sync();
    }
    sinceStep++;
    const el = document.createElement('div');
    el.className = 'pn-section';
    const staff = document.createElement('div');
    if (tag) el.append(Object.assign(document.createElement('div'), { className: 'pn-tag', textContent: `New · ${tag}` }));
    el.append(staff);
    $('pn-page').append(el);
    const data = pianoSection({ keyId: P().key, right: P().right, left: P().left, range: P().range, style: P().style, index: written++ });
    sections.push({ data, el, staff, sheet: new GrandStaff(staff, data, { names: P().names, showTime: sections.length === 0 }) });
  }

  function fill(current) {
    while (sections.length < current + 1 + AHEAD) write();
  }

  function fresh() {
    stop();
    sections = [];
    sinceStep = 0;
    written = 0;
    $('pn-page').replaceChildren();
    fill(0);
    shownY = 0;
    place();
    sync();
    note('Press Start for a count-in of 4.');
  }

  // ----------------------------------------------------------- playing

  function start() {
    fresh();
    const ctx = createPlaybackContext();
    run = { ctx, segments: [], nextStart: ctx.currentTime + 0.3, section: 0, pass: 0, first: true, now: null };
    d.requestWakeLock();
    sync();
    $('pn-stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    run.raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (!run) return;
    cancelAnimationFrame(run.raf);
    run.ctx.close().catch(() => {});
    run = null;
    d.releaseWakeLock();
    renderBeats(null);
    $('pn-pass').textContent = '';
    sync();
  }

  /** Put the next pass over a section on the clock, with its clicks and any notes the app plays. */
  function schedule() {
    const { ctx } = run;
    const beat = 60 / P().bpm;
    const passes = PASSES[P().mode];
    const section = sections[run.section];
    // Nothing to practise alone if that hand has nothing to play.
    const hands = section.data.left === 0 ? 'right' : passes[run.pass];
    const countIn = run.first || passes.length > 1;
    const t = run.nextStart;
    const start = t + (countIn ? BEATS * beat : 0);
    if (countIn) scheduleBarClicks(ctx, METER, t, beat, 1, 1);
    if (P().drums) scheduleDrums({ ctx, style: beatForPiano(section.data.style, section.data.swing), start, beat, bars: SECTION_BARS });
    else scheduleBarClicks(ctx, METER, start, beat, SECTION_BARS, 0.6);
    const sounding = ['right', 'left'].filter((h) => P().sound === 'both' || P().sound === h || (P().sound === 'rest' && hands !== 'both' && hands !== h));
    section.data.bars.forEach((bar, b) => {
      for (const h of sounding) for (const e of bar[h]) if (!e.tied) for (const m of e.midis) {
        const at = swung(e.beat, section.data.swing);
        schedulePiano(ctx, m, start + (b * BEATS + at) * beat, (swung(e.beat + (e.held ?? e.beats), section.data.swing) - at) * beat * 0.95, state.a4, 0.14);
      }
    });
    const end = start + SECTION_BARS * BEATS * beat;
    const lastPass = run.pass === passes.length - 1;
    run.segments.push({ section, hands, t, start, end, beat, lastPass, pass: run.pass, passes: passes.length });
    run.first = false;
    run.nextStart = end;
    run.pass = lastPass ? 0 : run.pass + 1;
    if (lastPass) run.section++;
  }

  function frame() {
    if (!run) return;
    run.raf = requestAnimationFrame(frame);
    const { ctx } = run;
    if (run.nextStart - ctx.currentTime < 1.5) {
      fill(run.section);
      schedule();
    }
    const now = ctx.currentTime - (ctx.outputLatency || 0);
    while (run.segments.length > 1 && now >= run.segments[1].t) run.segments.shift();
    const seg = run.segments[0];
    if (seg !== run.now) {
      run.now = seg;
      seg.section.el.dataset.hands = seg.hands;
      $('pn-pass').textContent = seg.passes > 1 ? `${PASS_TEXT[seg.hands]} (${seg.pass + 1} of ${seg.passes})` : '';
      if (seg.start === seg.t) note('');
      prune();
    }
    const pos = (now - seg.start) / seg.beat;
    const counting = pos < 0;
    const beats = Math.max(0, Math.floor(counting ? pos + BEATS : pos));
    renderBeats(now < seg.t ? null : beats % BEATS, counting);
    if (counting && now >= seg.t) note(seg.passes > 1 ? `Get ready: ${PASS_TEXT[seg.hands].toLowerCase()}` : 'Get ready…');
    else if (seg.passes > 1 && !counting) note('');
    const bar = counting ? 0 : Math.min(SECTION_BARS - 1, Math.floor(beats / BEATS));
    for (const s of sections) s.sheet.setBar(s === seg.section ? bar : null);
    scroll(seg, Math.max(0, pos) / BEATS);
  }

  /** Forget music that's long gone, without the page jumping. */
  function prune() {
    while (sections.indexOf(run.now.section) > 1) {
      const old = sections.shift();
      shownY -= old.el.offsetHeight;
      old.el.remove();
      run.section--;
    }
  }

  /**
   * Scroll steadily: the line being played drifts from a line's height down
   * the window up to the top, with the next always underneath.
   */
  function scroll(seg, bars) {
    const { lines } = seg.section.sheet;
    const li = Math.max(0, lines.findLastIndex((l) => l.first <= bars));
    const line = lines[li];
    const frac = Math.min(1, (bars - line.first) / line.bars.length);
    const top = seg.section.staff.offsetTop + line.top;
    // On the way back to the start of the same four bars there's no line to move on to.
    const stay = li === lines.length - 1 && !seg.lastPass;
    const target = Math.max(0, top - SYSTEM_HEIGHT + (stay ? 0.5 : frac) * SYSTEM_HEIGHT);
    shownY += (target - shownY) * 0.08;
    place();
  }

  const place = () => ($('pn-page').style.transform = `translateY(${-shownY * size}px) scale(${size})`);

  /**
   * Shrink the music a little where the window is short, so the whole of the
   * next line (left hand too) is in view all the time a line is being played.
   */
  function fit() {
    const room = $('pn-stage').clientHeight - 8; // its padding
    if (room <= 0) return;
    size = Math.max(0.82, Math.min(1, room / (SYSTEM_HEIGHT * 3 - 8)));
    $('pn-page').style.width = `${100 / size}%`;
    place();
  }
  new ResizeObserver(fit).observe($('pn-stage'));

  function renderBeats(current, counting = false) {
    const el = $('pn-beats');
    if (el.childElementCount !== BEATS) el.replaceChildren(...[1, 2, 3, 4].map((n) => Object.assign(document.createElement('span'), { textContent: String(n) })));
    [...el.children].forEach((c, i) => {
      c.classList.toggle('on', i === current);
      c.classList.toggle('count', counting && i === current);
    });
  }

  // For automated tests only (?debug in the URL).
  if (/[?&]debug\b/.test(location.search)) window.__piano = () => ({ run, sections, shownY });

  return { enter: fresh, leave: stop };
}
