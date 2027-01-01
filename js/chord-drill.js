// Chord drill: a new chord every few seconds, to get the shapes into your
// hands. Chords you say are hard are saved and come up more often until
// you've met them a few times without trouble. No DOM code.

import { CHORD_TYPES, makeChord, inversionsOf, WHITE_ROOTS, ALL_ROOTS } from './chords.js?v=6.3';

/** Seconds per chord at each level. */
export const SPEEDS = [10, 8, 6, 5, 4, 3.5, 3, 2.5, 2, 1.5];
export const DEFAULT_SPEED = 4; // index: 4 seconds
export const SPEED_UP_EVERY = 16; // chords without a hard one, for "speed up as I go"
export const LEARNT_AFTER = 4; // times met without trouble before a hard chord is let go

export const TRIADS = ['major', 'minor', 'dim', 'aug'];

/** The chords to choose from, as they're grouped on the screen. */
export const DRILL_GROUPS = [
  ['Basic', TRIADS],
  ['Sus and 6ths', ['sus2', 'sus4', 'six', 'minor6']],
  ['Add chords', ['add9', 'minorAdd9', 'add11', 'sixNine']],
  ['9ths', ['dom9', 'maj9', 'min9']],
];
const DRILL_TYPES = DRILL_GROUPS.flatMap(([, types]) => types);

/** The 7th chords built on each chord; the rest are only ever themselves. */
export const SEVENTHS = { major: ['dom7', 'maj7'], minor: ['min7'], dim: ['halfdim', 'dim7'], aug: [], sus4: ['sus7'] };

/** How often a 7th chord comes up. */
export const SEVENTH_CHOICES = [['none', 'No 7ths', 0], ['some', 'Sometimes', 0.25], ['half', 'Half the time', 0.5], ['only', '7ths only', 1]];

export const INVERSION_CHOICES = [
  ['0', 'Root position only', [0]],
  ['1', '+ 1st inversion', [0, 1]],
  ['2', '+ 1st and 2nd', [0, 1, 2]],
  ['3', 'All of them', [0, 1, 2, 3]],
];

export function newDrill() {
  return { types: [...TRIADS], sevenths: 'none', inversions: '0', roots: 'white', speed: DEFAULT_SPEED, show: 'half', faster: false, onlyHard: false, sound: false, hard: {} };
}

export const chordKey = (c) => `${c.rootPc}|${c.type}|${c.inversion}`;

export function chordFromKey(key) {
  const [rootPc, type, inversion] = key.split('|');
  return makeChord(Number(rootPc), type, Number(inversion));
}

/** The saved hard chords, hardest first. */
export function hardChords(drill) {
  return Object.entries(drill.hard)
    .map(([key, h]) => ({ key, chord: chordFromKey(key), ...h }))
    .sort((a, b) => b.times - a.times || a.fine - b.fine);
}

/** Save a chord as hard (or note that it still is). */
export function markHard(drill, chord) {
  const h = (drill.hard[chordKey(chord)] ||= { times: 0, fine: 0 });
  h.times++;
  h.fine = 0;
}

/**
 * A chord went by without being called hard. After a few of those a saved
 * chord counts as learnt and comes off the list.
 * @returns {boolean} whether it was just learnt
 */
export function markFine(drill, chord) {
  const h = drill.hard[chordKey(chord)];
  if (!h) return false;
  h.fine++;
  if (h.fine < LEARNT_AFTER) return false;
  delete drill.hard[chordKey(chord)];
  return true;
}

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** The next chord, avoiding the last couple. About a third come from the hard list. */
export function nextDrillChord(drill, recent = [], random = Math.random) {
  const avoid = new Set(recent.map(chordKey));
  const hard = Object.entries(drill.hard).filter(([key]) => !avoid.has(key));
  const listed = Object.keys(drill.hard).length;
  if (hard.length && ((drill.onlyHard && listed) || random() < 0.35)) {
    let r = random() * hard.reduce((s, [, h]) => s + h.times, 0);
    const [key] = hard.find(([, h]) => (r -= h.times) <= 0) || hard[0];
    return { ...chordFromKey(key), hard: true };
  }
  // With only one or two hard chords there's nothing else to alternate with.
  if (drill.onlyHard && listed) {
    const keys = Object.keys(drill.hard);
    return { ...chordFromKey(keys.find((k) => k !== chordKey(recent.at(-1) || {})) || keys[0]), hard: true };
  }
  const chosen = drill.types.filter((t) => DRILL_TYPES.includes(t));
  const types = chosen.length ? chosen : ['major'];
  const share = SEVENTH_CHOICES.find(([id]) => id === drill.sevenths)?.[2] ?? 0;
  const inversions = (INVERSION_CHOICES.find(([id]) => id === drill.inversions) || INVERSION_CHOICES[0])[2];
  const roots = drill.roots === 'white' ? WHITE_ROOTS : ALL_ROOTS;
  let chord = null;
  for (let i = 0; i < 20; i++) {
    let type = pick(types, random);
    if (SEVENTHS[type] && random() < share) {
      const sevenths = types.flatMap((t) => SEVENTHS[t] || []);
      if (sevenths.length) type = pick(SEVENTHS[type].length ? SEVENTHS[type] : sevenths, random);
    }
    chord = makeChord(pick(roots, random), type, pick(inversions.filter((n) => n < inversionsOf(type)), random));
    if (!avoid.has(chordKey(chord))) break;
  }
  return drill.hard[chordKey(chord)] ? { ...chord, hard: true } : chord;
}

export const chordAbout = (chord) => CHORD_TYPES[chord.type].about;
