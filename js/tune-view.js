// Play a Tune: a random melody on the staff for your recorder. "Note by
// note" waits for you to play each note before moving on (with the
// fingering if you want it); "In time" gives a count-in and marks both
// the rhythm and the notes.

import { LEVELS, OnsetTracker, meterOf, scoreRhythm, barVerdicts, resultMarks, playedBeats } from './rhythm.js?v=6.1';
import { RhythmSheet } from './notation.js?v=6.1';
import { scheduleBarClicks, clicksPerBar, clickIndex, playDemo } from './rhythm-play.js?v=6.1';
import { writtenMidi } from './recorders.js?v=6.1';
import { noteInfo } from './music.js?v=6.1';
import { fingeringFor } from './ear.js?v=6.1';
import { fingeringSvg } from './ear-view.js?v=6.1';
import { KEYS, RANGES, generateTune, followTargets, Follower, matchedA4, consistentOffset } from './tune.js?v=6.1';

const BAR_CHOICES = [2, 4, 8];

export function initTuneView(d) {
  const { $, state } = d;
  state.tune ||= {};
  const T = () => state.tune;
  T().key ||= 'C';
  T().range ||= '5';
  T().level ||= 1;
  T().bars ||= 4;
  T().how ||= 'time'; // 'time' (count-in, marks rhythm too) or 'follow' (waits for you)
  if (T().fingering == null) T().fingering = true;

  let tune = null;
  let sheet = null;
  let active = null; // a follow run, an in-time run, or a demo

  // ----------------------------------------------------------- controls

  for (const k of KEYS) $('tn-key').add(new Option(k.name, k.id));
  for (const [v, label] of RANGES) $('tn-range').add(new Option(label, v));
  for (const lvl of LEVELS.filter((l) => l.timeSigs.includes('4/4'))) $('tn-level').add(new Option(`${lvl.id}. ${lvl.name}`, String(lvl.id)));
  for (const b of BAR_CHOICES) $('tn-bars').add(new Option(`${b} bars`, String(b)));
  const onChange = (id, key, parse = (v) => v) => {
    $(id).addEventListener('change', (e) => {
      T()[key] = parse(e.target.value);
      d.save();
      newTune();
    });
  };
  onChange('tn-key', 'key');
  onChange('tn-range', 'range');
  onChange('tn-level', 'level', Number);
  onChange('tn-bars', 'bars', Number);
  function setHow(how) {
    stop();
    T().how = how;
    d.save();
    reset();
  }
  for (const how of ['time', 'follow']) $(`tn-how-${how}`).addEventListener('click', () => setHow(how));
  $('tn-intime').addEventListener('click', () => {
    setHow('time');
    startInTime();
  });
  $('tn-fingering').addEventListener('change', (e) => {
    T().fingering = e.target.checked;
    d.save();
    if (active?.kind === 'follow') showCurrent(active);
  });
  // "My fingering is right": retune the app to the recorder, or undo that.
  let retune = null; // the A (Hz) the button would switch to
  $('tn-match').addEventListener('click', () => {
    const before = state.a4;
    if (retune == null) return;
    d.setA4(retune);
    showInfo();
    const undoing = $('tn-match').dataset.undo === '1';
    if (active?.kind === 'follow') {
      active.follower.forgive();
      sheet.setWrongNotes(null);
      showCurrent(active);
    }
    $('tn-said').textContent = `Tuned to A = ${state.a4} Hz. Play the note again.`;
    $('tn-said').className = 'tn-said';
    if (undoing) offerRetune(null);
    else offerRetune(before, 'Undo', true);
  });
  function offerRetune(hz, label = '', undo = false) {
    retune = hz;
    $('tn-match').hidden = hz == null;
    $('tn-match').textContent = label;
    $('tn-match').dataset.undo = undo ? '1' : '';
  }

  const setBpm = (bpm) => {
    state.bpm = Math.max(40, Math.min(140, bpm));
    $('tn-bpm').textContent = String(state.bpm);
    d.save();
  };
  $('tn-slower').addEventListener('click', () => setBpm(state.bpm - 5));
  $('tn-faster').addEventListener('click', () => setBpm(state.bpm + 5));

  $('tn-start').addEventListener('click', () => (T().how === 'follow' ? startFollow() : startInTime()));
  $('tn-stop').addEventListener('click', () => {
    stop();
    reset();
  });
  $('tn-hear').addEventListener('click', () => hear());
  $('tn-new').addEventListener('click', () => newTune());
  $('tn-next').addEventListener('click', () => newTune());
  $('tn-again').addEventListener('click', () => reset());
  window.addEventListener('resize', () => tune && !$('view-tunes').hidden && sheet?.render());

  function syncControls() {
    $('tn-key').value = T().key;
    $('tn-range').value = T().range;
    $('tn-level').value = String(T().level);
    $('tn-bars').value = String(T().bars);
    for (const how of ['time', 'follow']) $(`tn-how-${how}`).setAttribute('aria-selected', String(T().how === how));
    $('tn-fingering').checked = T().fingering;
    $('tn-bpm').textContent = String(state.bpm);
    const follow = T().how === 'follow';
    for (const el of document.querySelectorAll('#view-tunes .tn-time-only')) el.hidden = follow;
    for (const el of document.querySelectorAll('#view-tunes .tn-follow-only')) el.hidden = !follow;
    const running = active && active.kind !== 'demo';
    $('tn-start').hidden = !!running;
    $('tn-stop').hidden = !running;
    $('tn-hear').disabled = !!running;
    $('tn-new').disabled = !!running;
    document.querySelector('#view-tunes .rh-controls').hidden = !!running;
    $('tn-how').hidden = !!running;
    $('tn-intime').hidden = !follow;
  }

  // ------------------------------------------------------------- tunes

  function newTune() {
    stop();
    tune = generateTune({ recorder: d.recorder(), keyId: T().key, range: T().range, level: T().level, bars: T().bars });
    reset();
  }

  /** Show the tune fresh, ready to play. */
  function reset() {
    stop();
    sheet = new RhythmSheet($('tn-sheet'), tune, (m) => writtenMidi(d.recorder(), m), d.recorder().clef, { wrongNotes: true });
    $('tn-results').hidden = true;
    $('tn-now').hidden = true;
    $('tn-error').hidden = true;
    offerRetune(null);
    showInfo();
    renderBeats(null);
    syncControls();
    setStatus(
      T().how === 'follow'
        ? 'Press Start, then play the tune at your own pace. Each note turns green when the mic hears it, and the next one lights up.'
        : `Press Start for a count-in of ${clicksPerBar(meterOf(tune))}, then play the whole tune. It keeps going whatever happens, and rates your notes and timing at the end.`,
    );
  }

  function showInfo() {
    const key = KEYS.find((k) => k.id === tune.keyId);
    const notes = tune.scale.map((m) => noteInfo(writtenMidi(d.recorder(), m)).name);
    $('tn-info').textContent = `${key.name} (${key.sig}) on the ${d.recorder().shortName} · notes: ${notes.join(' ')} · starts on ${noteName(followTargets(tune)[0].midi)} · tuned to A = ${state.a4} Hz`;
  }

  /** e.g. "F♯ +12 cents, 733 Hz". */
  function heardText(midi, freq) {
    const cents = Math.round((midi - Math.round(midi)) * 100);
    return `${noteName(Math.round(midi))} ${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} cents, ${Math.round(freq)} Hz`;
  }

  /** Name the wrong note; the same name in another octave needs saying which. */
  function wrongText(played, want) {
    const name = noteName(want);
    if (noteName(played) !== name) return `That's ${noteName(played)}. This one is ${name}.`;
    return played > want ? `Right name, but that's a higher ${name}. Play the lower one.` : `Right name, but that's a lower ${name}. Play the higher one.`;
  }

  const noteName = (midi) => noteInfo(writtenMidi(d.recorder(), midi)).name;

  function setStatus(text) {
    $('tn-status').textContent = text;
  }

  function renderBeats(current, counting = false) {
    const el = $('tn-beats');
    if (current == null) {
      el.replaceChildren();
      return;
    }
    const n = clicksPerBar(meterOf(tune));
    if (el.childElementCount !== n) el.replaceChildren(...Array.from({ length: n }, (_, i) => Object.assign(document.createElement('span'), { textContent: String(i + 1) })));
    [...el.children].forEach((c, i) => {
      c.classList.toggle('on', i === current);
      c.classList.toggle('count', counting && i === current);
    });
  }

  function hear() {
    stop();
    const run = { kind: 'demo' };
    active = run;
    setStatus('Listen…');
    run.cancel = playDemo(
      tune,
      state.bpm,
      state.a4,
      (pos) => sheet.setCursor(pos >= 0 ? pos : null),
      () => {
        if (active === run) active = null;
        sheet.setCursor(null);
        setStatus('Now you try: press Start.');
      },
    );
  }

  async function micOn() {
    $('tn-error').hidden = true;
    try {
      await d.startMic();
      return true;
    } catch (err) {
      d.showMicError($('tn-error'), err);
      return false;
    }
  }

  // ----------------------------------------------------- note by note

  async function startFollow() {
    stop();
    sheet.clearResults();
    $('tn-results').hidden = true;
    if (!(await micOn())) return;
    const targets = followTargets(tune);
    const run = { kind: 'follow', follower: new Follower(targets), statuses: new Map(), cancelled: false, started: performance.now() };
    active = run;
    d.requestWakeLock();
    syncControls();
    showCurrent(run);
    run.unsub = d.listener.onPitch((reading) => {
      if (run.cancelled) return;
      d.setLevel($('tn-mic'), reading);
      const heard = reading.freq && reading.rms >= reading.gate ? d.pitchToMidi(reading.freq) : null;
      $('tn-heard').textContent = heard != null ? `Hearing: ${heardText(heard, reading.freq)}` : 'Hearing: –';
      const r = run.follower.push(reading.audioTime, heard);
      if (!r) return;
      if (r.kind === 'hit') {
        mark(run, r.target, r.clean ? 'good' : 'close');
        offerRetune(null);
        sheet.setWrongNotes(null);
        if (run.follower.done) return finishFollow(run);
        showCurrent(run);
      } else {
        $('tn-said').textContent = wrongText(r.played, r.target.midi);
        $('tn-said').className = 'tn-said wrong';
        sheet.setWrongNotes(new Map([[r.target.idx, r.played]]));
        const hz = matchedA4(r.midi, r.target.midi, state.a4);
        offerRetune(hz, `Sure it's ${noteName(r.target.midi)}? Tune the app to my recorder`);
        mark(run, r.target, 'wrong');
        setTimeout(() => {
          if (active === run && run.follower.current === r.target) mark(run, r.target, 'now');
        }, 450);
      }
    });
  }

  function mark(run, target, status) {
    for (const i of [target.idx, ...target.also]) run.statuses.set(i, status);
    sheet.setResults(run.statuses);
  }

  function showCurrent(run) {
    const t = run.follower.current;
    if (!t) return;
    mark(run, t, 'now');
    const { pos } = run.follower;
    $('tn-now').hidden = false;
    $('tn-want').textContent = noteName(t.midi);
    $('tn-count').textContent = `note ${pos + 1} of ${run.follower.targets.length}`;
    if (!run.follower.misses.has(pos)) {
      $('tn-said').textContent = pos === 0 ? 'Play the first note.' : 'Next note…';
      $('tn-said').className = 'tn-said';
    }
    const f = T().fingering ? fingeringFor(d.recorder(), t.midi) : null;
    $('tn-fing').innerHTML = f ? fingeringSvg(f) : '';
    $('tn-fing').hidden = !f;
    setStatus('Play each note in turn. Tongue repeated notes so the mic hears them separately.');
  }

  function finishFollow(run) {
    const secs = (performance.now() - run.started) / 1000;
    stop();
    sheet.setResults(run.statuses);
    sheet.setCursor(null);
    $('tn-now').hidden = true;
    const s = run.follower.summary();
    showResults(
      s.score,
      s.score === 100 ? 'Every note right first time!' : s.score >= 80 ? 'Nice reading!' : s.score >= 60 ? 'Getting there' : 'Keep practising',
      `${s.clean}/${s.total} notes right first time · ${s.wrongs} wrong note${s.wrongs === 1 ? '' : 's'} · ${Math.round(secs)}s`,
      s.wrongs ? ['Amber notes took more than one go. Try this tune again, or press 🔊 to hear how it goes.'] : ['Now try the same tune in time.'],
    );
    setStatus('Green: right first time. Amber: needed another go.');
  }

  // ------------------------------------------------------------ in time

  async function startInTime() {
    stop();
    sheet.clearResults();
    $('tn-results').hidden = true;
    if (!(await micOn())) return;
    const ctx = d.listener.ctx;
    const beat = 60 / state.bpm;
    const m = meterOf(tune);
    const t0 = ctx.currentTime + 0.3;
    const start = t0 + m.bpb * beat;
    const end = start + tune.totalBeats * beat;
    scheduleBarClicks(ctx, m, t0, beat, 1);
    if (state.clickWhilePlaying) scheduleBarClicks(ctx, m, start, beat, tune.bars, 0.7);
    const latency = d.rhythmLatency();
    const run = { kind: 'time', tracker: new OnsetTracker(), ctx, start, beat, latency, cancelled: false };
    active = run;
    d.requestWakeLock();
    syncControls();
    run.unsub = d.listener.onPitch((reading) => {
      if (run.cancelled) return;
      d.setLevel($('tn-mic'), reading);
      const midi = reading.freq ? d.pitchToMidi(reading.freq) : null;
      const tonal = midi != null || (reading.clarity >= 0.4 && reading.rms >= reading.gate);
      for (const b of reading.blocks) run.tracker.push(b.t, b.rms, reading.gate, midi, tonal);
      const now = reading.audioTime;
      const pos = (now - (ctx.outputLatency || 0) - start) / beat;
      if (pos < 0) {
        const count = pos < -m.bpb ? -1 : clickIndex(pos, m);
        renderBeats(count, true);
        setStatus(count >= clicksPerBar(m) - 1 ? 'Go!' : `Count-in: ${count + 1}`);
      } else {
        renderBeats(clickIndex(pos % m.bpb, m));
        sheet.setCursor(pos);
        setStatus(`Bar ${Math.min(tune.bars, Math.floor(pos / m.bpb) + 1)} of ${tune.bars}`);
      }
      if (now > end + latency + 0.35) finishInTime(run, now);
    });
  }

  function finishInTime(run, now) {
    const played = run.tracker
      .finish(now)
      .map((n) => ({ start: n.start - run.latency - run.start, end: n.end - run.latency - run.start, midi: n.midi }))
      .filter((n) => n.start >= -0.5 * run.beat);
    stop();
    let result = scoreRhythm(tune, played, state.bpm, { checkPitch: true });
    // Every note out by the same amount: the tuning is wrong, not the
    // player. Correct it for good, and mark this go as if it had been right.
    const before = state.a4;
    const offset = consistentOffset(result.notes.filter((n) => n.played?.midi != null).map((n) => ({ heard: n.played.midi, want: n.event.midi })));
    const hz = offset == null ? null : matchedA4(offset, 0, before);
    if (hz != null && hz !== before) {
      const shift = 12 * Math.log2(hz / before);
      for (const n of played) if (n.midi != null) n.midi -= shift;
      d.setA4(hz);
      showInfo();
      result = scoreRhythm(tune, played, state.bpm, { checkPitch: true });
    }
    sheet.setCursor(null);
    const { statuses, offsets } = resultMarks(tune, result);
    sheet.setResults(statuses, offsets);
    sheet.setBarLabels(barVerdicts(tune, result));
    sheet.setPlayed(playedBeats(result, played, run.beat));
    const wrong = result.notes.filter((n) => n.wrongPitch);
    sheet.setWrongNotes(new Map(wrong.map((n) => [tune.events.indexOf(n.event), Math.round(n.played.midi)])));
    const tips = wrong.slice(0, 6).map((n) => `Bar ${n.event.bar + 1}: you played ${noteName(Math.round(n.played.midi))}, it's ${noteName(n.event.midi)}.`);
    tips.push(...result.tips.filter((t) => !/wrong pitch/.test(t)).slice(0, 2));
    if (state.a4 !== before) tips.unshift(`Every note was coming out the same amount ${state.a4 > before ? 'sharp' : 'flat'}, so the app has tuned itself to your recorder on this device (A = ${state.a4} Hz, was ${before}). Your notes are marked with that fixed. You can change it in Settings on the home screen.`);
    const right = result.notes.filter((n) => n.played && !n.wrongPitch).length;
    showResults(
      result.overall,
      result.overall >= 85 ? 'Great playing!' : result.overall >= 65 ? 'Nice' : 'Keep at it',
      `${right}/${result.total} right notes · ${result.onTime}/${result.total} on time · ${result.missed} missed`,
      tips,
    );
    setStatus('Green: right note, on time. Amber: a bit early or late. Red: off the beat. Grey: missed. For a wrong note, the written note stays black and the small red one is what you played.');
  }

  function showResults(score, verdict, detail, tips) {
    const ring = $('tn-score-ring');
    ring.style.setProperty('--pct', String(score));
    ring.style.setProperty('--ring', d.scoreColor(score));
    $('tn-score-value').textContent = String(score);
    $('tn-verdict').textContent = verdict;
    $('tn-detail').textContent = detail;
    $('tn-tips').replaceChildren(...tips.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    $('tn-results').hidden = false;
    syncControls();
    $('tn-results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function stop() {
    const run = active;
    active = null;
    if (!run) return;
    run.cancelled = true;
    run.cancel?.();
    run.unsub?.();
    if (run.kind !== 'demo') {
      d.listener.stop();
      d.releaseWakeLock();
      d.setLevel($('tn-mic'), { rms: 0, gate: 0 });
    }
    renderBeats(null);
    syncControls();
  }

  // For automated tests only (?debug in the URL): lets a simulated player see the notes.
  if (typeof location !== 'undefined' && /[?&]debug\b/.test(location.search)) window.__tune = () => ({ tune, run: active });

  return {
    enter() {
      if (!tune) newTune();
      else reset();
    },
    leave() {
      stop();
    },
    recorderChanged() {
      if (tune) newTune();
    },
    get busy() {
      return !!active;
    },
    stopIfRunning() {
      if (active) {
        stop();
        reset();
      }
    },
  };
}
