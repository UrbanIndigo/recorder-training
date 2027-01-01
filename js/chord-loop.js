// Progression Loops: chord progressions written as steps of the key, so
// one progression can be played, and remembered, in all twelve. No DOM code.

import { CHORD_TYPES } from './chords.js?v=6.2';

const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJOR_KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MINOR_KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];

/**
 * One word per bar; "_" puts two chords in a bar. Capitals are major, small
 * letters minor, counted from the home chord of a major scale. After a slash
 * is the bass note, when it isn't the root. `meter` is beats in a bar (4 if
 * it isn't given). `home` is the
 * key to start in (0 = C).
 */
export const PROGRESSIONS = [
  { id: 'pianoman', group: 'Songs', name: 'Piano Man: verse and chorus (16 bars)', meter: 3, bars: 'I V/VII IV/VI I/V IV I/III II7 V I V/VII IV/VI I/V IV V7 I I', about: 'In 3/4, like a waltz. The secret is the left hand: in C it just walks down, C B A G F E D.' },
  { id: 'pianoman2', group: 'Songs', name: 'Piano Man: the “la la la” part (8 bars)', meter: 3, bars: 'vi vi/V II7/♯IV IV vi vi/V II7/♯IV V7', about: 'In 3/4. The left hand walks down again, in C: A G F♯ F.' },
  { id: 'three', group: 'Pop and rock', name: '1 4 5 4', bars: 'I IV V IV', about: 'Three-chord rock, as in Wild Thing.' },
  { id: 'axis', group: 'Pop and rock', name: '1 5 6m 4', bars: 'I V vi IV', about: 'The four-chord song: Let It Be, Someone Like You and hundreds more.' },
  { id: 'axis6', group: 'Pop and rock', name: '6m 4 1 5', bars: 'vi IV I V', about: 'The same four chords starting on the minor, as in Zombie.' },
  { id: 'fifties', group: 'Pop and rock', name: '1 6m 4 5', bars: 'I vi IV V', about: 'The 1950s one: Stand By Me.' },
  { id: 'royal', group: 'Pop and rock', name: '4 5 3m 6m', bars: 'IV V iii vi', about: 'Used all over Japanese pop. It keeps almost getting home.' },
  { id: 'canon', group: 'Pop and rock', name: 'Pachelbel’s Canon', bars: 'I V vi iii IV I IV V', home: 2, about: 'Eight chords, going round for ever.' },
  { id: 'andalusian', group: 'Pop and rock', name: '1m ♭7 ♭6 5', bars: 'i ♭VII ♭VI V', minor: true, home: 9, about: 'Walking down in a minor key: Hit the Road Jack.' },
  { id: 'blues', group: 'Blues', name: '12-bar blues', bars: 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7', about: 'Three chords, twelve bars. Learn it as three lines of four.' },
  { id: 'jazzblues', group: 'Blues', name: 'Jazz blues', bars: 'I7 IV7 I7 I7 IV7 IV7 I7 VI7 ii7 V7 I7_VI7 ii7_V7', home: 5, about: 'The blues with a 2–5–1 to get home.' },
  { id: '251', group: 'Jazz', name: '2–5–1', bars: 'ii7 V7 Imaj7 Imaj7', about: 'The most important one in jazz. Know this in every key and most standards open up.' },
  { id: '251m', group: 'Jazz', name: 'Minor 2–5–1', bars: 'iiø7 V7 i7 i7', minor: true, about: 'The same move in a minor key, with a half-diminished 2.' },
  { id: 'turn', group: 'Jazz', name: '1 6 2 5 turnaround', bars: 'Imaj7 vi7 ii7 V7', about: 'Goes round and round: the end of countless tunes.' },
  { id: 'rhythm', group: 'Jazz', name: 'Rhythm changes (first 4 bars)', bars: 'Imaj7_vi7 ii7_V7 iii7_VI7 ii7_V7', home: 10, about: 'From I Got Rhythm. Two chords a bar, so start slowly.' },
  { id: 'autumn', group: 'Jazz standards', name: 'Autumn Leaves (first 8 bars)', bars: 'iv7 ♭VII7 ♭IIImaj7 ♭VImaj7 iiø7 V7 i7 i7', minor: true, home: 4, about: 'A 2–5–1 in the major key, then one in the minor. A great first standard.' },
  { id: 'flyme', group: 'Jazz standards', name: 'Fly Me to the Moon (first 8 bars)', bars: 'vi7 ii7 V7 Imaj7 IVmaj7 viiø7 III7 vi7', about: 'Each root is a fourth above the last, nearly all the way.' },
  { id: 'atrain', group: 'Jazz standards', name: 'Take the A Train (first 8 bars)', bars: 'Imaj7 Imaj7 II7 II7 ii7 V7 Imaj7 Imaj7', about: 'Listen for the surprise: the 2 is major first, then minor.' },
  { id: 'bluebossa', group: 'Jazz standards', name: 'Blue Bossa (16 bars)', bars: 'i7 i7 iv7 iv7 iiø7 V7 i7 i7 ♭iii7 ♭VI7 ♭IImaj7 ♭IImaj7 iiø7 V7 i7 i7', minor: true, about: 'Minor, then a 2–5–1 in a key a semitone up, then home again.' },
];

const TYPES = { '': ['major', 'minor'], 7: ['dom7', 'min7'], maj7: ['maj7', 'minMaj7'], ø7: ['halfdim', 'halfdim'], '°7': ['dim7', 'dim7'] };

/** Read one chord such as "♭IIImaj7". */
function parse(text) {
  const [, sign, numeral, suffix] = /^([♭♯]?)([IViv]+)(.*)$/.exec(text);
  const step = ROMAN.indexOf(numeral.toUpperCase());
  const small = numeral !== numeral.toUpperCase();
  return { step, semis: (MAJOR[step] + { '♭': -1, '♯': 1, '': 0 }[sign] + 12) % 12, type: TYPES[suffix][small ? 1 : 0], number: `${sign}${step + 1}${small && suffix !== 'ø7' && suffix !== '°7' ? 'm' : ''}`, suffix };
}

/** A note some letters and semitones above another, spelled for its letter. */
function above(letter, pc, steps, semis) {
  const l = (letter + steps) % 7;
  const p = (pc + semis) % 12;
  return { letter: l, pc: p, name: LETTERS[l] + (ACC[((p - LETTER_PC[l] + 18) % 12) - 6] ?? '') };
}

export const progressionById = (id) => PROGRESSIONS.find((p) => p.id === id) || PROGRESSIONS[1];
export const keyName = (prog, pc) => (prog.minor ? `${MINOR_KEYS[pc]} minor` : `${MAJOR_KEYS[pc]} major`);
export const shortKey = (prog, pc) => (prog.minor ? `${MINOR_KEYS[pc]}m` : MAJOR_KEYS[pc]);

/**
 * A progression in a key.
 * @returns {{bar, beat, beats, symbol, number, suffix, type, tones: {name, pc}[]}[]}
 */
export function chordsInKey(prog, keyPc) {
  const key = (prog.minor ? MINOR_KEYS : MAJOR_KEYS)[keyPc];
  const tonic = LETTERS.indexOf(key[0]);
  return prog.bars.split(' ').flatMap((bar, b) => {
    const chords = bar.split('_');
    return chords.map((whole, i) => {
      const [text, under] = whole.split('/');
      const c = parse(text);
      const u = under && parse(under);
      const root = above(tonic, keyPc, c.step, c.semis);
      const type = CHORD_TYPES[c.type];
      const bass = u ? above(tonic, keyPc, u.step, u.semis) : root;
      const beats = meterOf(prog) / chords.length;
      return { bar: b, beat: b * meterOf(prog) + i * beats, beats, type: c.type, number: c.number, suffix: c.suffix, over: u ? `/${u.number}` : '', bass, symbol: root.name + type.symbol + (u ? `/${bass.name}` : ''), tones: type.tones.map(([semis, steps]) => above(root.letter, root.pc, steps, semis)) };
    });
  });
}

/** Beats in a bar. */
export const meterOf = (prog) => prog.meter || 4;

/** The drum beat that suits a progression. */
export function beatForLoop(prog) {
  if (meterOf(prog) === 3) return 'waltz';
  if (prog.id === 'bluebossa') return 'bossa';
  if (prog.id === 'blues') return 'shuffle';
  return prog.group === 'Pop and rock' ? 'pop' : 'swing';
}

export const barCount = (prog) => prog.bars.split(' ').length;

/**
 * Hands for each chord: the bass note for the left, and for the right the
 * chord in whichever inversion is nearest the one before.
 * @returns {{bass: number, right: number[]}[]}
 */
export function voiceLoop(chords) {
  let centre = 65;
  return chords.map(({ tones, bass }) => {
    let best = null;
    tones.forEach((_, i) => {
      const order = [...tones.slice(i), ...tones.slice(0, i)];
      for (const start of [48, 60]) {
        const notes = [start + order[0].pc];
        for (const t of order.slice(1)) notes.push(notes.at(-1) + ((t.pc - notes.at(-1) % 12 + 12) % 12));
        if (notes[0] < 53 || notes.at(-1) > 79) continue;
        const middle = notes.reduce((a, b) => a + b, 0) / notes.length;
        const away = Math.abs(middle - centre);
        if (!best || away < best.away) best = { away, middle, notes };
      }
    });
    centre = best.middle * 0.7 + 65 * 0.3;
    return { bass: 40 + ((bass.pc - 4 + 12) % 12), right: best.notes };
  });
}

export const KEY_ORDERS = [
  ['fourths', 'Round the circle (C F B♭ E♭…)'],
  ['semitone', 'Up a semitone each time'],
  ['tone', 'Up a tone each time'],
  ['random', 'Surprise me'],
  ['unknown', 'Only keys I haven’t ticked'],
];

/** The key to go to next. */
export function nextLoopKey(pc, order, known = [], random = Math.random) {
  if (order === 'semitone') return (pc + 1) % 12;
  if (order === 'tone') return (pc + 2) % 12;
  if (order === 'random') return (pc + 1 + Math.floor(random() * 11)) % 12;
  if (order === 'unknown') {
    for (let i = 1; i <= 12; i++) if (!known.includes((pc + 5 * i) % 12)) return (pc + 5 * i) % 12;
  }
  return (pc + 5) % 12;
}

export const SHOW_CHOICES = [
  ['names', 'Chord names'],
  ['first', 'Names the first time, then hide them'],
  ['numbers', 'Numbers only (work out the chords)'],
  ['nothing', 'Nothing: all from memory'],
];

/** What to print for the chords in a given time round. */
export function shownAs(show, round, peek) {
  if (peek || show === 'names' || (show === 'first' && round === 0)) return 'names';
  return show === 'numbers' ? 'numbers' : 'hidden';
}

export function newLoop() {
  return { id: 'axis', keyPc: 0, order: 'fourths', rounds: 4, show: 'names', sound: 'click', keys: true, bpm: 60, drums: 'auto', known: {} };
}
