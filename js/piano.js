// Piano sheet music for two hands, made up as you go. Each hand has its
// own difficulty: what makes two hands hard is the left hand having to do
// something different, so its levels are ordered by how independent it
// has to be. No DOM code, so it can be unit tested.

import { KEYS } from './tune.js?v=6.3';
import { diatonicStep } from './music.js?v=6.3';

export const SECTION_BARS = 4;
export const BEATS = 4;

/** Right-hand levels: rhythms, as bars of note lengths in beats (negative = rest). */
export const RIGHT_LEVELS = [
  { id: 1, name: 'Whole and half notes', bars: [[4], [2, 2], [2, 2], [2, -2]] },
  { id: 2, name: 'Quarter notes', bars: [[2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [2, 2]] },
  { id: 3, name: 'Quarter rests', bars: [[1, 1, 1, -1], [2, 1, -1], [1, -1, 1, 1], [1, 1, 2], [1, -1, 2]] },
  { id: 4, name: 'Eighth notes', bars: [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 0.5, 0.5, 1, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5, 1, 1], [1, 1, 0.5, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [0.5, 0.5, 1, 1, 1]] },
  { id: 5, name: 'Dotted rhythms', bars: [[1.5, 0.5, 1, 1], [1.5, 0.5, 1.5, 0.5], [1.5, 0.5, 0.5, 0.5, 1], [0.5, 0.5, 1, 1.5, 0.5], [0.5, 0.5, 0.5, 0.5, 1.5, 0.5]] },
  { id: 6, name: 'Sixteenths and syncopation', bars: [[0.5, 1, 0.5, 0.5, 1, 0.5], [0.5, 1, 0.5, 0.5, 0.5, 1], [0.25, 0.25, 0.25, 0.25, 1, 0.5, 0.5, 1], [0.5, 0.25, 0.25, 1, 0.5, 0.25, 0.25, 1],
    // 1-e-a and 1-e-and
    [0.25, 0.5, 0.25, 1, 0.25, 0.5, 0.25, 1], [0.25, 0.25, 0.5, 1, 0.25, 0.25, 0.5, 1], [1, 0.25, 0.5, 0.25, 0.5, 0.5, 1], [0.25, 0.25, 0.5, 0.5, 0.5, 0.25, 0.5, 0.25, 1], [0.5, 0.25, 0.25, 0.25, 0.25, 0.5, 1, 1], [1, 0.25, 0.25, 0.5, 1, 0.25, 0.5, 0.25]] },
  // From here bars are put together beat by beat: see busyBar.
  { id: 7, name: 'Mixed sixteenths (1-and-a, 1-e-a, 1-e-and)', bars: [] },
  { id: 8, name: 'Non-stop sixteenths', bars: [] },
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
  { id: 8, name: 'Its own tune, with sixteenths', tip: 'Count "one-e-and-a" out loud, and notice which hand has the quick notes.' },
];

/**
 * Styles. Chords are scale degrees (0 = the home chord); `rhythms` are
 * extra right-hand bars for the level they're listed under, and `left`
 * renames the left-hand levels that differ from the classical ones.
 */
export const STYLES = {
  classical: {
    name: 'Classical',
    about: 'Three simple chords, and hands that stay put.',
    progressions: [[0, 3, 4, 0], [0, 4, 3, 4], [0, 0, 3, 4], [0, 4, 0, 3], [3, 0, 4, 0]],
    left: {},
  },
  pop: {
    name: 'Pop',
    about: 'The four-chord songs: an open fifth in the left hand under a tune that pushes ahead of the beat.',
    progressions: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [0, 3, 5, 4]],
    rhythms: { 4: [[1, 0.5, 0.5, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1, 1]], 5: [[1.5, 0.5, 1, 1], [1, 0.5, 0.5, 1.5, 0.5]], 6: [[0.5, 1, 0.5, 0.5, 0.5, 1], [0.5, 1, 0.5, 0.5, 0.25, 0.25, 1]] },
    left: { 4: ['Open fifths', 'Little finger and thumb, on 1 and 3.'], 5: ['Driving quarter notes', 'The low note repeats, with the fifth on beat 3.'], 6: ['Rolling eighths', 'Low, fifth, octave, fifth: rock your hand from side to side.'] },
  },
  blues: {
    name: 'Blues',
    about: 'A 12-bar blues going round and round. Swing the eighths: long, short.',
    swing: true,
    dominant: true,
    blue: true,
    // Twelve bars, so three sections in order.
    form: [[0, 0, 0, 0], [3, 3, 0, 0], [4, 3, 0, 4]],
    rhythms: { 4: [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 0.5, 0.5, 1, -1]], 5: [[0.5, 0.5, 0.5, 0.5, 1.5, 0.5], [-0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 0.5, 0.5, -1]], 6: [[-0.5, 0.5, 0.5, 0.5, 1, 1], [0.5, 1, 0.5, 1, -1], [0.5, 1, 0.5, 0.5, 0.5, 1]] },
    left: { 4: ['Shuffle chords', 'The fifth, then the sixth: only your thumb side moves.'], 5: ['Climbing quarter notes', '1 3 5 6 of each chord. Learn the shape once, then move it.'], 6: ['Boogie eighths', 'Up the chord and back down. Get it rolling before adding the right hand.'] },
  },
  jazz: {
    name: 'Jazz',
    about: 'Seventh chords that keep circling home (2–5–1). Swing the eighths: long, short.',
    swing: true,
    sevenths: true,
    progressions: [[1, 4, 0, 5], [1, 4, 0, 0], [2, 5, 1, 4], [0, 5, 1, 4]],
    rhythms: { 4: [[1, 0.5, 0.5, 1, 1], [1, 0.5, 0.5, 0.5, 0.5, 1]], 5: [[-0.5, 0.5, 1, 1, 1], [1.5, 0.5, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1.5, 0.5]], 6: [[-0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [0.5, 1, 0.5, 0.5, 0.5, 1], [-0.5, 1, 0.5, 0.5, 1, 0.5]] },
    left: { 4: ['Shell chords', 'Just the bottom note and the 7th: the two notes that say which chord it is.'], 5: ['Walking bass', 'A note on every beat, walking up the chord and stepping into the next one.'], 6: ['Off-beat chords', 'Beat 1, then just before beat 3, then rest. Say "one… and" out loud.'] },
  },
  bossa: {
    name: 'Bossa nova',
    about: 'Soft Brazilian jazz: straight, even eighths, with a gently rocking bass.',
    sevenths: true,
    progressions: [[0, 0, 1, 4], [1, 4, 0, 5], [0, 5, 1, 4]],
    rhythms: { 4: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 1, 1]], 5: [[1.5, 0.5, 1, 1], [1.5, 0.5, 1.5, 0.5]], 6: [[0.5, 1, 0.5, 0.5, 0.5, 1], [-0.5, 0.5, 1, 0.5, 0.5, 1], [0.5, 0.25, 0.25, 0.5, 1, 0.5, 1]] },
    left: { 4: ['Shell chords', 'Just the bottom note and the 7th, on 1 and 3.'], 5: ['Two and two', 'The low note twice, then the fifth twice.'], 6: ['Bossa bass', 'Long, short, long, short: it leans into beats 3 and 1.'] },
  },
};

/** What a left-hand level is called in a style, and how to go about it. */
export function leftLevel(style, id) {
  const special = STYLES[style]?.left[id];
  return special ? { id, name: special[0], tip: special[1] } : LEFT_LEVELS[id];
}

/** Where a beat falls when the eighths are swung (long–short, about 2:1). */
export function swung(beat, swing) {
  const whole = Math.floor(beat + 1e-9);
  const f = beat - whole;
  if (!swing || f < 1e-9) return beat;
  return whole + (f <= 0.5 ? (f / 0.5) * (2 / 3) : 2 / 3 + ((f - 0.5) / 0.5) * (1 / 3));
}

/** Which hand plays in each pass over a section. */
export const PASSES = {
  straight: ['both'],
  build: ['right', 'left', 'both', 'both'],
};

// Where the thumb and little finger sit: the home note for each hand.
const HOME = { C: [60, 48], G: [67, 43], F: [65, 41], D: [62, 50], Bb: [70, 46] };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const degreeMidi = (home, deg) => home + 12 * Math.floor(deg / 7) + MAJOR[((deg % 7) + 7) % 7];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

/**
 * A note of the key, or altered (alt −1 = flattened), with where it's
 * written: a flattened third is still a third, whatever the key.
 */
function noteAt(home, deg, alt = 0) {
  const midi = degreeMidi(home, deg) + alt;
  const step = diatonicStep(home) + deg;
  const plain = 12 * (Math.floor(step / 7) + 1) + LETTER_PC[((step % 7) + 7) % 7];
  const acc = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' }[midi - plain];
  return { midi, step, acc, name: 'CDEFGAB'[((step % 7) + 7) % 7] + acc };
}

// Chords a left hand can reach from one position (classical).
const LEFT_CHORD = { 0: [0, 2, 4], 3: [0, 3], 4: [1, 4] };

/** Semitones to add to a note to fit a chord: a blues 7th is always flat. */
function alteration(style, root, deg) {
  if (!style.dominant || (((deg - root) % 7) + 7) % 7 !== 6) return 0;
  // Of the seventh chords on 1, 4 and 5 only the one on 5 has a flat 7th already.
  return root === 4 ? 0 : -1;
}

/** Its name for above the staff, like Dm7. */
function chordSymbol(style, root, home) {
  const minor = [1, 2, 5].includes(root);
  const seventh = style.dominant ? '7' : !style.sevenths ? '' : root === 4 || minor ? '7' : 'maj7';
  return noteAt(home, root).name + (minor ? 'm' : '') + seventh;
}

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** Turn note lengths into events with a beat. */
function layOut(lengths) {
  let beat = 0;
  return lengths.map((len) => {
    const beats = Math.abs(len);
    const e = { beat, beats, notes: [], midis: [] };
    if (len < 0) e.rest = true;
    if (beats === 1.5 || beats === 3) e.dotted = true;
    beat += beats;
    return e;
  });
}

// Ways to fill one beat, by how often each comes up.
const AND_A = [0.5, 0.25, 0.25]; // 1-and-a
const E_A = [0.25, 0.5, 0.25]; // 1-e-a
const E_AND = [0.25, 0.25, 0.5]; // 1-e-and
const BUSY_BEATS = {
  7: [[AND_A, 4], [E_A, 3], [E_AND, 3], [[0.5, 0.5], 2], [[1], 2], [[0.25, 0.25, 0.25, 0.25], 1]],
  8: [[[0.25, 0.25, 0.25, 0.25], 5], [AND_A, 2], [E_A, 2], [E_AND, 2]],
  left: [[AND_A, 2], [E_A, 1], [E_AND, 1], [[0.5, 0.5], 4], [[1], 3]],
};

/** A full bar built beat by beat, with sixteenths in at least `least` of its beats. */
function busyBar(cells, least, random) {
  const total = cells.reduce((s, [, w]) => s + w, 0);
  const beats = Array.from({ length: BEATS }, () => {
    let r = random() * total;
    return (cells.find(([, w]) => (r -= w) < 0) || cells[0])[0];
  });
  const plain = () => beats.flatMap((b, i) => (b.includes(0.25) ? [] : [i]));
  while (BEATS - plain().length < least) beats[pick(plain(), random)] = pick([AND_A, E_A, E_AND], random);
  return beats.flat();
}

/**
 * Turn one note of a bar into a rest, in about `chance` of bars: a quarter,
 * an eighth, or the sixteenth that starts a beat. Beat 1 is usually kept,
 * as it's where the hands find each other.
 */
function withRest(lengths, chance, random) {
  if (random() >= chance || lengths.some((l) => l < 0)) return lengths;
  let beat = 0;
  const places = [];
  lengths.forEach((l, i) => {
    if ((l === 1 || l === 0.5 || (l === 0.25 && beat % 1 === 0)) && (beat > 0 || random() < 0.2)) places.push(i);
    beat += l;
  });
  if (!places.length) return lengths;
  const at = pick(places, random);
  return lengths.map((l, i) => (i === at ? -l : l));
}
const REST_CHANCE = 0.55;

/** Sixteenths are played evenly, so sections with them don't swing. */
export const swings = (style, right, left) => !!STYLES[style]?.swing && right < 7 && left < 8;

const play = (e, notes) => Object.assign(e, { notes, midis: notes.map((n) => n.midi) });

const barRest = () => [{ beat: 0, beats: BEATS, notes: [], midis: [], rest: true, barRest: true }];

const TIE_CHANCE = 0.45;
const TIE_OVER_BAR = 0.8; // the ones most worth practising, and seldom possible

/**
 * Could the note before be held into this one? Only where a tie is needed to
 * write it: over a bar line, over the middle of the bar, or from off the beat
 * onto it.
 */
function canTie(last, e) {
  if (!last || last.tied || e.beat % 1 !== 0 || e.beats < 0.5) return false;
  return e.beat % 2 === 0 || last.beat % 1 !== 0;
}

/**
 * A tune over a bar: mostly steps, landing on a chord note on beats 1 and 3.
 * `walk` carries on from bar to bar: where the tune has got to, and (if
 * `walk.ties`) the note before, which may be tied over to the next.
 */
function melody(events, style, chord, home, top, walk, random) {
  const chordNotes = (style.sevenths || style.dominant ? [0, 2, 4, 6] : [0, 2, 4]).map((t) => (chord + t) % 7);
  let quick = false; // the note before was a sixteenth
  for (const e of events) {
    if (e.rest) {
      walk.last = null;
      continue;
    }
    if (walk.ties && canTie(walk.last, e) && random() < (e.beat === 0 ? TIE_OVER_BAR : TIE_CHANCE)) {
      const { last } = walk;
      // Held notes still have to fit the chord on the strong beats.
      const fits = e.beat % 2 !== 0 || chordNotes.includes(walk.deg % 7);
      if (fits && !walk.alt && !alteration(style, chord, walk.deg)) {
        last.tieNext = true;
        last.held = last.beats + e.beats; // how long it sounds
        e.tied = true;
        play(e, last.notes);
        walk.last = e;
        quick = false;
        continue;
      }
    }
    const r = random();
    // Quick notes move to a new finger rather than repeat.
    const size = r < 0.12 && !quick ? 0 : r < 0.75 ? 1 : 2;
    const dir = random() < 0.5 ? -1 : 1;
    let deg = walk.deg + dir * size;
    if (deg < 0 || deg > top) deg = walk.deg - dir * size;
    deg = Math.max(0, Math.min(top, deg));
    const strong = e.beat % 2 === 0;
    if (strong) {
      const tones = Array.from({ length: top + 1 }, (_, d) => d).filter((d) => chordNotes.includes(d % 7) && !(quick && d === walk.deg));
      deg = tones.reduce((a, b) => (Math.abs(b - deg) < Math.abs(a - deg) ? b : a));
    }
    walk.deg = deg;
    quick = e.beats < 0.5;
    let alt = alteration(style, chord, deg);
    // The blue note: a flat third, off the strong beats (or over the 4 chord, which has it anyway).
    if (style.blue && deg % 7 === 2 && chord !== 3 && !strong && random() < 0.5) alt = -1;
    play(e, [noteAt(home, deg, alt)]);
    walk.alt = alt;
    walk.last = e;
  }
  return events;
}

/** The left hand's bar. `next` is the chord after, for a bass line to walk to. */
function leftBar(level, style, chord, next, home, ceiling, walk, random) {
  const bar = (lengths, degs) => {
    let i = 0;
    return layOut(lengths).map((e) => (e.rest ? e : play(e, [].concat(degs[i++]).map((d) => noteAt(home, d, alteration(style, chord, d))))));
  };
  if (level >= 7) return melody(layOut(withRest(level === 8 ? busyBar(BUSY_BEATS.left, 1, random) : pick([...RIGHT_LEVELS[3].bars, ...RIGHT_LEVELS[4].bars.slice(0, 3)], random), REST_CHANCE, random)), style, chord, home, 4, walk, random);
  if (style === STYLES.classical) {
    const tones = LEFT_CHORD[chord];
    const low = tones[0], high = tones.at(-1), mid = tones[1];
    if (level === 2) return bar([4], [chord]);
    if (level === 3) return bar([2, 2], [low, high]);
    if (level === 4) return bar([2, 2], [[low, high], [low, high]]);
    if (level === 5) return bar([1, 1, 1, 1], tones.length === 3 ? [low, mid, high, mid] : [low, high, low, high]);
    return bar(Array(8).fill(0.5), tones.length === 3 ? [low, high, mid, high, low, high, mid, high] : [low, high, low, high, low, high, low, high]);
  }
  // How far the pattern climbs above its root. A chord that would climb into
  // the right hand's notes is played an octave lower.
  const climb = { 2: 0, 3: 4, 4: 6, 5: 4, 6: 6 }[level];
  const reach = style === STYLES.pop ? { 4: 4, 6: 7 }[level] ?? climb
    : style === STYLES.blues ? { 4: 5, 5: 5 }[level] ?? climb
      : style === STYLES.bossa && level === 6 ? 4 : climb;
  const rootOf = (c) => {
    const low = c > 4 ? c - 7 : c;
    return noteAt(home, low + reach, alteration(style, c, low + reach)).midi > ceiling ? low - 7 : low;
  };
  const r = rootOf(chord);
  if (level === 2) return bar([4], [r]);
  if (level === 3) return bar([2, 2], [r, r + 4]);
  if (style === STYLES.pop) {
    if (level === 4) return bar([2, 2], [[r, r + 4], [r, r + 4]]);
    if (level === 5) return bar([1, 1, 1, 1], [r, r, r + 4, r]);
    return bar(Array(8).fill(0.5), [r, r + 4, r + 7, r + 4, r, r + 4, r + 7, r + 4]);
  }
  if (style === STYLES.blues) {
    if (level === 4) return bar([2, 2], [[r, r + 4], [r, r + 5]]);
    if (level === 5) return bar([1, 1, 1, 1], [r, r + 2, r + 4, r + 5]);
    return bar(Array(8).fill(0.5), [r, r + 2, r + 4, r + 5, r + 6, r + 5, r + 4, r + 2]);
  }
  if (level === 4) return bar([2, 2], [[r, r + 6], [r, r + 6]]);
  if (style === STYLES.bossa) {
    if (level === 5) return bar([1, 1, 1, 1], [r, r, r + 4, r + 4]);
    return bar([1.5, 0.5, 1.5, 0.5], [r, r + 4, r + 4, r]);
  }
  if (level === 5) {
    // Walk up the chord, then step into the next root from the side we're on.
    const to = rootOf(next);
    return bar([1, 1, 1, 1], [r, r + 2, r + 4, to >= r + 3 ? to - 1 : to + 1]);
  }
  return bar([1.5, 0.5, -2], [[r + 2, r + 6], [r + 2, r + 6]]);
}

/**
 * Four bars for two hands.
 * @param {object} o
 * @param {string} o.keyId
 * @param {number} o.right right-hand level (1–8)
 * @param {number} o.left left-hand level (0–8)
 * @param {'five'|'octave'} [o.range] right-hand notes: one hand position, or an octave
 * @param {string} [o.style] a key of STYLES
 * @param {number} [o.index] which section this is, for styles with a longer form
 * @returns {{keyId, keySig, right, left, style, swing, bars: {chord, symbol, right: object[], left: object[]}[]}}
 */
export function pianoSection({ keyId = 'C', right = 1, left = 2, range = 'five', style: styleId = 'classical', index = 0, random = Math.random }) {
  const style = STYLES[styleId] || STYLES.classical;
  const key = KEYS.find((k) => k.id === keyId) || KEYS[0];
  const [rHome, lHome] = HOME[key.id];
  const top = range === 'octave' ? 7 : 4;
  // No ties when the hands take turns: the next bar is the other hand's.
  const rWalk = { deg: pick([0, 2, 4], random), ties: right > 3 && left !== 1 };
  const lWalk = { deg: pick([0, 2, 4], random), ties: left > 6 };
  const extra = (level) => style.rhythms?.[level] || [];
  // Sixteenths don't swing: swung styles use their own top level instead.
  const own = style.swing && right === 6 ? extra(6) : [...RIGHT_LEVELS[right - 1].bars, ...extra(right), ...extra(right)];
  const easier = [...RIGHT_LEVELS[Math.max(0, right - 2)].bars, ...extra(right - 1)];
  const chords = style.form ? style.form[index % style.form.length] : pick(style.progressions, random);
  const following = style.form ? style.form[(index + 1) % style.form.length][0] : 0;
  const bars = chords.map((chord, b) => {
    const rhythm = () => layOut(withRest(right >= 7 ? busyBar(BUSY_BEATS[right], 3, random) : pick(random() < (right === 6 ? 0.95 : right > 3 ? 0.85 : 0.7) ? own : easier, random), right > 3 ? REST_CHANCE : 0, random));
    const symbol = style === STYLES.classical ? '' : chordSymbol(style, chord, rHome);
    if (left === 1) {
      // One hand plays the bar, the other the next.
      return b % 2 === 0
        ? { chord, symbol, right: melody(rhythm(), style, chord, rHome, top, rWalk, random), left: barRest() }
        : { chord, symbol, right: barRest(), left: melody(layOut(pick(RIGHT_LEVELS[Math.min(right, 2) - 1].bars, random)), style, chord, lHome, 4, lWalk, random) };
    }
    return {
      chord,
      symbol,
      right: melody(rhythm(), style, chord, rHome, top, rWalk, random),
      left: left === 0 ? barRest() : leftBar(left, style, chord, chords[b + 1] ?? following, lHome, Math.min(60, rHome - 1), lWalk, random),
    };
  });
  return { keyId: key.id, keySig: key.signs, right, left, style: styleId, swing: swings(styleId, right, left), bars };
}

/**
 * Sharps, flats and naturals to print beside a hand's notes in one bar:
 * only where the key signature, or an earlier sign in the bar, says otherwise.
 * @returns {Map<object, string>} note -> sign
 */
export function signsFor(events, keySig) {
  const out = new Map();
  const signature = new Map(keySig.map((n) => [n[0], n[1]]));
  const inForce = new Map();
  for (const e of events) for (const n of e.notes) {
    const current = inForce.get(n.step) ?? signature.get(n.name[0]) ?? '';
    if (n.acc !== current) out.set(n, n.acc || '♮');
    inForce.set(n.step, n.acc);
  }
  return out;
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
    const allEighths = prev && e.beats === 0.5 && g.every((k) => events[k].beats === 0.5) && half(prev) === half(e)
      && !events.some((x) => !x.rest && x.beats < 0.5 && Math.floor(x.beat) === Math.floor(e.beat));
    if (prev && g.at(-1) === i - 1 && (sameBeat || (allEighths && g.length % 2 === 0))) g.push(i);
    else groups.push([i]);
  });
  return groups.filter((g) => g.length > 1);
}
