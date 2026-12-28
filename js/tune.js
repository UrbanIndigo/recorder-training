// Tunes: a random melody to sight-read and play on your recorder. Real
// rhythms from the rhythm levels, notes from a major key that fits the
// recorder, moving mostly by step, and ending on the home note. Plus the
// logic for "follow" mode, where the music waits for you to play each note.
// No DOM code, so it can be unit tested.

import { memoryExercise } from './memory.js?v=5.1';

/** Keys to play in (sounding pitch class of the home note; sharps and flats fit the app's spelling). */
export const KEYS = [
  { id: 'C', name: 'C major', pc: 0, sig: 'no sharps or flats', signs: [] },
  { id: 'G', name: 'G major', pc: 7, sig: 'F♯', signs: ['F♯'] },
  { id: 'F', name: 'F major', pc: 5, sig: 'B♭', signs: ['B♭'] },
  { id: 'D', name: 'D major', pc: 2, sig: 'F♯ and C♯', signs: ['F♯', 'C♯'] },
  { id: 'Bb', name: 'B♭ major', pc: 10, sig: 'B♭ and E♭', signs: ['B♭', 'E♭'] },
];

/** How many notes the tune can use. */
export const RANGES = [
  ['3', 'First 3 notes (1 2 3)'],
  ['5', 'First 5 notes (1 to 5)'],
  ['octave', 'One octave'],
  ['wide', 'Bigger range (up to a 10th)'],
];

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const mod12 = (n) => ((n % 12) + 12) % 12;

/**
 * The notes (sounding MIDI, low to high) a tune can use: the major scale
 * of `keyId` around the lowest home note the recorder has, kept within
 * the easy part of the recorder (up to an octave and a sixth above its
 * lowest note, where the fingering chart ends). If there isn't room above
 * the home note, the scale carries on below it.
 */
export function tuneScale(recorder, keyId, range) {
  const key = KEYS.find((k) => k.id === keyId) || KEYS[0];
  const top = recorder.lowest + 21;
  const tonic = recorder.lowest + mod12(key.pc - recorder.lowest);
  const want = { 3: 3, 5: 5, octave: 8, wide: 10 }[range] ?? 5;
  const inKey = (m) => MAJOR.includes(mod12(m - tonic));
  const out = [];
  // The small ranges start on the home note (1 2 3, 1 to 5). Bigger ones
  // start from the lowest note in the key, so the tune sits in the
  // recorder's comfortable low register around the home note.
  const from = want >= 8 ? recorder.lowest : tonic;
  for (let m = from; m <= top && out.length < want; m++) if (inKey(m)) out.push(m);
  // Not enough room above the home note: carry on below it.
  for (let m = tonic - 1; m >= recorder.lowest && out.length < want; m--) if (inKey(m)) out.unshift(m);
  return { tonic, notes: out };
}

/**
 * Give a rhythm notes: a walk over the scale that's mostly steps, some
 * small leaps and the odd repeat, starting on 1, 3 or 5 and ending on the
 * home note. Tied notes keep their note.
 */
export function melodise(exercise, scale, tonic, random = Math.random) {
  const tonicIdx = scale.flatMap((m, i) => (mod12(m - tonic) === 0 ? [i] : []));
  const starts = scale.flatMap((m, i) => ([0, 4, 7].includes(mod12(m - tonic)) && m >= tonic - 5 && m <= tonic + 7 ? [i] : []));
  let idx = starts.length ? starts[Math.floor(random() * starts.length)] : 0;
  const attacks = exercise.events.filter((e) => !e.rest && !e.tied);
  const last = attacks.at(-1);
  let prev = null;
  for (const e of exercise.events) {
    if (e.rest) continue;
    if (e.tied) {
      e.midi = prev;
      continue;
    }
    if (prev != null) {
      if (e === last) {
        // Home: the nearest home note.
        idx = tonicIdx.reduce((a, b) => (Math.abs(b - idx) < Math.abs(a - idx) ? b : a), tonicIdx[0] ?? 0);
      } else {
        const r = random();
        let step = r < 0.12 ? 0 : r < 0.72 ? 1 : r < 0.92 ? 2 : 3 + Math.floor(random() * 2);
        if (scale.length <= 3) step = Math.min(step, 1);
        const dir = random() < 0.5 ? -1 : 1;
        let next = idx + dir * step;
        if (next < 0 || next >= scale.length) next = idx - dir * step; // turn round at the ends
        idx = Math.max(0, Math.min(scale.length - 1, next));
      }
    }
    e.midi = scale[idx];
    prev = e.midi;
  }
  return exercise;
}

/** A random tune: a rhythm level's rhythms, in a key, for a recorder. */
export function generateTune({ recorder, keyId = 'C', range = '5', level = 1, meter = '4/4', bars = 4, random = Math.random }) {
  const { tonic, notes } = tuneScale(recorder, keyId, range);
  const ex = memoryExercise({ level, meter, pitches: [tonic], bars, random });
  melodise(ex, notes, tonic, random);
  const keySig = (KEYS.find((k) => k.id === keyId) || KEYS[0]).signs;
  return { ...ex, keyId, keySig, tonic, scale: notes };
}

// ------------------------------------------------------------ follow mode

/** The notes you play in turn: each attacked note (ties are part of the note before). */
export function followTargets(exercise) {
  const out = [];
  exercise.events.forEach((e, i) => {
    if (e.rest) return;
    if (e.tied && out.length) out.at(-1).also.push(i);
    else out.push({ idx: i, midi: e.midi, beat: e.beat, also: [] });
  });
  return out;
}

/**
 * The tuning reference (Hz for A) that makes a note heard at `heardMidi`,
 * measured against `a4`, come out as `wantMidi`. For when the fingering is
 * right but every note reads sharp or flat: a baroque-pitch recorder, the
 * wrong reference in Settings, or a device that misreports its sample rate.
 * Null if it's too far out (over 1.6 semitones) to be a tuning difference.
 */
export function matchedA4(heardMidi, wantMidi, a4) {
  const off = heardMidi - wantMidi;
  if (Math.abs(off) > 1.6) return null;
  const hz = a4 * 2 ** (off / 12);
  if (hz < 380 || hz > 510) return null;
  // Close to a standard pitch (within 15 cents): use that.
  const standard = [440, 415].find((s) => Math.abs(12 * Math.log2(hz / s)) < 0.15);
  return standard ?? Math.round(hz);
}

/**
 * How far out the tuning is, in semitones, when every note is out by the
 * same amount: that's the device or the reference pitch, not the fingers.
 * Needs at least four notes, on three different pitches, nearly all
 * agreeing. Null if the notes are fine or the mistakes vary.
 * @param {{heard: number, want: number}[]} notes
 */
export function consistentOffset(notes) {
  if (notes.length < 4 || new Set(notes.map((n) => n.want)).size < 3) return null;
  const offs = notes.map((n) => n.heard - n.want).sort((a, b) => a - b);
  const mid = offs[offs.length >> 1];
  if (Math.abs(mid) < 0.4 || Math.abs(mid) > 1.6) return null;
  return offs.filter((o) => Math.abs(o - mid) <= 0.35).length >= 0.8 * offs.length ? mid : null;
}

export const HOLD_SECONDS = 0.18; // a note held steadily this long counts
const BREAK_SECONDS = 0.06; // silence shorter than this is a wobble, not tonguing
const CHANGE_SECONDS = 0.05; // a new pitch must last this long to be a new note
const TOLERANCE = 0.5; // semitones either side; recorders aren't always bang in tune

/**
 * Follow mode, one pitch reading at a time. Feed it {t, midi} (midi null
 * when nothing's heard). It says when you've played the note it's waiting
 * for ('hit'), or held a different one ('wrong', with what you played),
 * and wants a fresh attack (or a change of note) before counting the same
 * note twice, so repeated notes need tonguing again.
 */
export class Follower {
  constructor(targets) {
    this.targets = targets;
    this.pos = 0;
    this.since = null; // when the current steady note began
    this.note = null; // the note being held
    this.used = false; // this held note has already counted
    this.wrongs = 0;
    this.lastHeard = null; // time of the last reading with a pitch
    this.change = null; // a different pitch that may be a new note
    this.samples = []; // pitch readings of the held note
    this.wrongsHere = 0; // wrong notes since the last right one
    this.misses = new Set(); // target positions you played wrong at least once
  }

  get done() {
    return this.pos >= this.targets.length;
  }

  get current() {
    return this.targets[this.pos] || null;
  }

  push(t, midi) {
    // Nothing heard: only a real break (see below) ends the note, so a
    // moment's wobble doesn't count as a new one.
    if (this.done || midi == null) return null;
    const gap = this.lastHeard == null ? Infinity : t - this.lastHeard;
    this.lastHeard = t;
    if (this.note == null || gap > BREAK_SECONDS) {
      this.begin(t, midi);
      // The tail of the note just played, after a short break: not a wrong go at the next one.
      const last = this.targets[this.pos - 1];
      if (last && gap < 0.25 && Math.abs(midi - last.midi) < 0.7 && last.midi !== this.current.midi) this.used = true;
      return null;
    }
    if (Math.abs(midi - this.note) > 0.7) {
      // A different note, once it's lasted long enough not to be a blip.
      if (!this.change || Math.abs(midi - this.change.midi) > 0.7) this.change = { t, midi };
      else if (t - this.change.t >= CHANGE_SECONDS) this.begin(this.change.t, midi);
      return null;
    }
    this.change = null;
    this.samples.push(midi);
    if (this.used || t - this.since < HOLD_SECONDS) return null;
    this.used = true;
    const want = this.current.midi;
    if (Math.abs(midi - want) <= TOLERANCE) {
      const hit = { kind: 'hit', target: this.current, pos: this.pos, clean: !this.misses.has(this.pos) };
      this.pos++;
      this.wrongsHere = 0;
      return hit;
    }
    this.wrongs++;
    this.wrongsHere++;
    this.misses.add(this.pos);
    const sorted = [...this.samples].sort((a, b) => a - b);
    return { kind: 'wrong', target: this.current, pos: this.pos, played: Math.round(midi), midi: sorted[sorted.length >> 1] };
  }

  /** Start timing a new note. */
  begin(t, midi) {
    this.note = Math.round(midi);
    this.since = t;
    this.used = false;
    this.change = null;
    this.samples = [midi];
  }

  /** The tuning was wrong, not the player: forget the wrong tries at this note and listen afresh. */
  forgive() {
    this.wrongs -= this.wrongsHere;
    this.wrongsHere = 0;
    this.misses.delete(this.pos);
    this.note = null;
    this.since = null;
    this.used = false;
  }

  /** How it went: notes right first time out of all of them. */
  summary() {
    const total = this.targets.length;
    const clean = total - this.misses.size;
    return { total, clean, wrongs: this.wrongs, score: total ? Math.round((clean / total) * 100) : 0 };
  }
}
