// Piano sheet music for two hands, made up as you go. Each hand has its
// own difficulty: what makes two hands hard is the left hand having to do
// something different, so its levels are ordered by how independent it
// has to be. No DOM code, so it can be unit tested.

import { KEYS } from './tune.js?v=4.9';

export const SECTION_BARS = 4;
export const BEATS = 4;

/** Right-hand levels: rhythms, as bars of note lengths in beats (negative = rest). */
export const RIGHT_LEVELS = [
  { id: 1, name: 'Whole and half notes', bars: [[4], [2, 2]] },
  { id: 2, name: 'Quarter notes', bars: [[2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [2, 2]] },
  { id: 3, name: 'Quarter rests', bars: [[1, 1, 1, -1], [2, 1, -1], [1, -1, 1, 1], [1, 1, 2], [1, -1, 2]] },
  { id: 4, name: 'Eighth notes', bars: [[0.5, 0.5, 1, 1, 1], [1, 1, 0.5, 0.5, 1], [1, 0.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 2], [0.5, 0.5, 1, 0.5, 0.5, 1]] },
  { id: 5, name: 'Dotted rhythms', bars: [[1.5, 0.5, 2], [1.5, 0.5, 1, 1], [2, 1.5, 0.5], [3, 1], [1.5, 0.5, 1.5, 0.5]] },
  { id: 6, name: 'Sixteenths and syncopation', bars: [[0.5, 1, 0.5, 2], [0.5, 1, 0.5, 1, 1], [0.25, 0.25, 0.25, 0.25, 1, 2], [0.5, 0.25, 0.25, 1, 1, 1], [1, 0.5, 0.25, 0.25, 2]] },
];

/** Left-hand levels, from no left hand at all to a tune of its own. */
export const LEFT_LEVELS = [
  { id: 0, name: 'Right hand only', tip: 'Just the right hand, to get used to reading along.' },
  { id: 1, name: 'Hands take turns', tip: 'Only one hand plays at a time. Get the resting hand ready early.' },
  { id: 2, name: 'One long note a bar', tip: 'The hands land together on beat 1, then the left just holds.' },
  { id: 3, name: 'Two half notes a bar', tip: 'The left plays on 1 and 3. Notice which right-hand note it lands with.' },
  { id: 4, name: 'Two-note chords', tip: 'Still on 1 and 3, but two notes at once. Feel the shape before you play it.' },
  { id: 5, name: 'Steady quarter notes', tip: 'The left is your metronome: a note on every beat, whatever the right does.' },
  { id: 6, name: 'Broken chords in eighths', tip: 'Get the left going on its own until you can stop thinking about it, then add the right.' },
  { id: 7, name: 'Its own tune', tip: 'Two tunes at once. Go slowly, and work out where the hands meet.' },
];

/** Which hand plays in each pass over a section. */
export const PASSES = {
  straight: ['both'],
  build: ['right', 'left', 'both', 'both'],
};

// Where the thumb and little finger sit: the home note for each hand.
const HOME = { C: [60, 48], G: [67, 43], F: [65, 41], D: [62, 50], Bb: [70, 46] };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const degreeMidi = (home, deg) => home + 12 * Math.floor(deg / 7) + MAJOR[((deg % 7) + 7) % 7];

// Chords as the notes a left hand can reach without moving (0 = home note).
const LEFT_CHORD = { I: [0, 2, 4], IV: [0, 3], V: [1, 4] };
const ROOT = { I: 0, IV: 3, V: 4 };
const CHORD_TONES = { I: [0, 2, 4], IV: [3, 5, 0], V: [4, 6, 1] };
const PROGRESSIONS = [['I', 'IV', 'V', 'I'], ['I', 'V', 'IV', 'V'], ['I', 'I', 'IV', 'V'], ['I', 'V', 'I', 'IV'], ['IV', 'I', 'V', 'I']];

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** Turn note lengths into events with a beat. */
function layOut(lengths) {
  let beat = 0;
  return lengths.map((len) => {
    const beats = Math.abs(len);
    const e = { beat, beats, midis: [] };
    if (len < 0) e.rest = true;
    if (beats === 1.5 || beats === 3) e.dotted = true;
    beat += beats;
    return e;
  });
}

const barRest = () => [{ beat: 0, beats: BEATS, midis: [], rest: true, barRest: true }];

/** A tune over a bar: mostly steps, landing on a chord note on beats 1 and 3. */
function melody(events, chord, home, top, walk, random) {
  for (const e of events) {
    if (e.rest) continue;
    const r = random();
    const size = r < 0.12 ? 0 : r < 0.75 ? 1 : 2;
    const dir = random() < 0.5 ? -1 : 1;
    let deg = walk.deg + dir * size;
    if (deg < 0 || deg > top) deg = walk.deg - dir * size;
    deg = Math.max(0, Math.min(top, deg));
    if (e.beat % 2 === 0) {
      const tones = Array.from({ length: top + 1 }, (_, d) => d).filter((d) => CHORD_TONES[chord].includes(d % 7));
      deg = tones.reduce((a, b) => (Math.abs(b - deg) < Math.abs(a - deg) ? b : a));
    }
    walk.deg = deg;
    e.midis = [degreeMidi(home, deg)];
  }
  return events;
}

function leftBar(level, chord, home, walk, random) {
  const tones = LEFT_CHORD[chord];
  const low = tones[0], high = tones.at(-1), mid = tones[1];
  const notes = (lengths, degs) => layOut(lengths).map((e, i) => ({ ...e, midis: [].concat(degs[i]).map((d) => degreeMidi(home, d)) }));
  if (level === 2) return notes([4], [ROOT[chord]]);
  if (level === 3) return notes([2, 2], [low, high]);
  if (level === 4) return notes([2, 2], [[low, high], [low, high]]);
  if (level === 5) return notes([1, 1, 1, 1], tones.length === 3 ? [low, mid, high, mid] : [low, high, low, high]);
  if (level === 6) return notes(Array(8).fill(0.5), tones.length === 3 ? [low, high, mid, high, low, high, mid, high] : [low, high, low, high, low, high, low, high]);
  return melody(layOut(pick([...RIGHT_LEVELS[1].bars, ...RIGHT_LEVELS[3].bars, ...RIGHT_LEVELS[4].bars.slice(0, 2)], random)), chord, home, 4, walk, random);
}

/**
 * Four bars for two hands.
 * @param {object} o
 * @param {string} o.keyId
 * @param {number} o.right right-hand level (1–6)
 * @param {number} o.left left-hand level (0–7)
 * @param {'five'|'octave'} [o.range] right-hand notes: one hand position, or an octave
 * @returns {{keyId, keySig, right, left, bars: {chord, right: object[], left: object[]}[]}}
 */
export function pianoSection({ keyId = 'C', right = 1, left = 2, range = 'five', random = Math.random }) {
  const key = KEYS.find((k) => k.id === keyId) || KEYS[0];
  const [rHome, lHome] = HOME[key.id];
  const top = range === 'octave' ? 7 : 4;
  const rWalk = { deg: pick([0, 2, 4], random) };
  const lWalk = { deg: pick([0, 2, 4], random) };
  const own = RIGHT_LEVELS[right - 1].bars;
  const easier = RIGHT_LEVELS[Math.max(0, right - 2)].bars;
  const bars = pick(PROGRESSIONS, random).map((chord, b) => {
    const rhythm = () => layOut(pick(random() < 0.7 ? own : easier, random));
    if (left === 1) {
      // One hand plays the bar, the other the next.
      return b % 2 === 0
        ? { chord, right: melody(rhythm(), chord, rHome, top, rWalk, random), left: barRest() }
        : { chord, right: barRest(), left: melody(layOut(pick(RIGHT_LEVELS[Math.min(right, 2) - 1].bars, random)), chord, lHome, 4, lWalk, random) };
    }
    return {
      chord,
      right: melody(rhythm(), chord, rHome, top, rWalk, random),
      left: left === 0 ? barRest() : leftBar(left, chord, lHome, lWalk, random),
    };
  });
  return { keyId: key.id, keySig: key.signs, right, left, bars };
}

/** Where to put each hand: sounding MIDI of the right thumb and the left little finger. */
export const handPosition = (keyId) => ({ right: HOME[keyId][0], left: HOME[keyId][1] });

/**
 * One step harder or easier. The left hand moves first, as that's what
 * two-handed playing is about; the right follows once it can't.
 * @returns {{right: number, left: number}}
 */
export function stepDifficulty({ right, left }, dir) {
  if (dir > 0) {
    if (left < LEFT_LEVELS.length - 1) return { right, left: left + 1 };
    return { right: Math.min(RIGHT_LEVELS.length, right + 1), left };
  }
  if (left > 1) return { right, left: left - 1 };
  return { right: Math.max(1, right - 1), left };
}

/**
 * Notes to beam together in a hand's bar: runs of eighths and shorter
 * within a beat, or across two beats if they're all eighths.
 * @returns {number[][]} groups of event indexes (two or more notes each)
 */
export function beamGroups(events) {
  const groups = [];
  events.forEach((e, i) => {
    if (e.rest || e.beats > 0.5) return;
    const g = groups.at(-1);
    const prev = g && events[g.at(-1)];
    const half = (x) => Math.floor(x.beat / 2);
    const sameBeat = prev && Math.floor(prev.beat) === Math.floor(e.beat);
    const allEighths = prev && e.beats === 0.5 && g.every((k) => events[k].beats === 0.5) && half(prev) === half(e);
    if (prev && g.at(-1) === i - 1 && (sameBeat || (allEighths && g.length % 2 === 0))) g.push(i);
    else groups.push([i]);
  });
  return groups.filter((g) => g.length > 1);
}
