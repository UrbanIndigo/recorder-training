// Hear the Chords: recognising the move from one chord to the next by its
// feel, in any key. Chords are scale degrees (1 = home), so C to Am and
// D to Bm are the same move. No DOM code.

const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

export const EAR_KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** The chords of a major key by degree, with how each one feels. */
export const DEGREES = {
  1: { minor: false, feel: 'Home. Settled, nothing left to say.' },
  2: { minor: true, feel: 'Soft and gentle, on its way somewhere, usually to the 5.' },
  3: { minor: true, feel: 'Wistful: close to home, but shaded.' },
  4: { minor: false, feel: 'Opens out and lifts, like taking a step away from home.' },
  5: { minor: false, feel: 'Leans forward: it wants to go home.' },
  6: { minor: true, feel: 'Home’s sad twin: it shares two of home’s three notes.' },
};

/** Which chords can come up, easiest to tell apart first. */
export const EAR_LEVELS = [
  { id: 1, name: '1 and 5', degrees: [1, 5] },
  { id: 2, name: '1, 4 and 5', degrees: [1, 4, 5] },
  { id: 3, name: '1, 4, 5 and 6 minor', degrees: [1, 4, 5, 6] },
  { id: 4, name: '+ 2 minor', degrees: [1, 2, 4, 5, 6] },
  { id: 5, name: '+ 3 minor', degrees: [1, 2, 3, 4, 5, 6] },
];

/** Songs where a move can be heard. */
const SONGS = {
  '1>5': 'the first change in Let It Be',
  '5>6': 'the second change in Let It Be',
  '6>4': 'the third change in Let It Be',
  '1>6': 'the first change in Stand By Me',
  '6>1': null,
  '4>5': 'the last change in Stand By Me, before it goes round again',
  '5>1': 'the end of most songs',
  '4>1': 'the “A-men” at the end of a hymn',
  '1>4': 'the first big change in Imagine',
  '1>3': 'the first change in Puff the Magic Dragon',
  '2>5': 'the start of almost every jazz ending',
};
export const songFor = (from, to) => SONGS[`${from}>${to}`] || '';

/** How common each move is in real songs (anything missing counts as 1). */
const COMMON = { '1>4': 3, '1>5': 3, '1>6': 3, '4>5': 3, '4>1': 3, '5>1': 4, '5>6': 2, '6>4': 3, '6>5': 2, '2>5': 4, '3>4': 2, '3>6': 2, '6>2': 2, '5>4': 2 };

/** A chord of a key: its name, spelled for that key, and its root. */
export function chordIn(key, degree) {
  const tonic = { letter: LETTERS.indexOf(key[0]), pc: (LETTER_PC[LETTERS.indexOf(key[0])] + (key[1] === '♯' ? 1 : key[1] === '♭' ? 11 : 0)) % 12 };
  const letter = (tonic.letter + degree - 1) % 7;
  const pc = (tonic.pc + MAJOR[degree - 1]) % 12;
  const diff = ((pc - LETTER_PC[letter] + 18) % 12) - 6;
  const { minor } = DEGREES[degree];
  return { degree, pc, minor, name: LETTERS[letter] + (diff === 1 ? '♯' : diff === -1 ? '♭' : '') + (minor ? 'm' : ''), number: `${degree}${minor ? 'm' : ''}` };
}

/**
 * Notes to play for a run of chords: the root in the bass, and the chord
 * above it moving as little as it can, the way a pianist would.
 * @returns {number[][]} MIDI notes, bass first
 */
export function voiceChords(key, degrees) {
  let centre = 64;
  return degrees.map((degree) => {
    const { pc, minor } = chordIn(key, degree);
    const pcs = [pc, pc + (minor ? 3 : 4), pc + 7].map((p) => p % 12);
    let best = null;
    for (let low = 52; low < 70; low++) {
      const i = pcs.indexOf(low % 12);
      if (i < 0) continue;
      const mid = low + ((pcs[(i + 1) % 3] - pcs[i] + 12) % 12);
      const top = mid + ((pcs[(i + 2) % 3] - pcs[(i + 1) % 3] + 12) % 12);
      const away = Math.abs((low + mid + top) / 3 - centre);
      if (!best || away < best.away) best = { away, notes: [low, mid, top] };
    }
    centre = (best.notes.reduce((a, b) => a + b, 0) / 3) * 0.7 + 64 * 0.3; // drift back to the middle
    return [40 + ((pc - 4 + 12) % 12), ...best.notes];
  });
}

export function newEar() {
  return { mode: 'guess', key: 'C', keys: 'same', level: 2, length: 1, moves: {}, recent: [] };
}

/** Home, then `length` chords, each different from the one before. Weak moves come up more. */
export function nextProgression(ear, last = null, random = Math.random) {
  const { degrees } = EAR_LEVELS.find((l) => l.id === ear.level) || EAR_LEVELS[1];
  let out;
  for (let attempt = 0; attempt < 6; attempt++) {
    out = [1];
    while (out.length <= ear.length) {
      const from = out.at(-1);
      const options = degrees.filter((d) => d !== from).map((d) => {
        const m = ear.moves[`${from}>${d}`];
        return [d, (COMMON[`${from}>${d}`] || 1) * (1 + 3 * (1 - (m ? m.ema : 0.5)))];
      });
      let r = random() * options.reduce((s, [, w]) => s + w, 0);
      out.push((options.find(([, w]) => (r -= w) < 0) || options[0])[0]);
    }
    if (!last || out.join() !== last.join()) break;
  }
  return out;
}

/** With only 1 and 5, a single move from home is always the same, so ask for two or more. */
export const shortest = (level) => (level === 1 ? 2 : 1);

/** The key for the next question. */
export function nextKey(ear, last, random = Math.random) {
  if (ear.keys !== 'change') return ear.key;
  const options = EAR_KEYS.filter((k) => k !== last);
  return options[Math.floor(random() * options.length)];
}

/**
 * Mark an answer: each chord after home, right or wrong. How well each
 * move is known only learns from places where the chord before was right.
 */
export function markAnswer(ear, progression, answer) {
  const right = progression.slice(1).map((d, i) => d === answer[i]);
  right.forEach((ok, i) => (i === 0 || right[i - 1]) && learn(ear, progression[i], progression[i + 1], ok));
  remember(ear, right.every(Boolean));
  return right;
}

export function learn(ear, from, to, ok) {
  const m = (ear.moves[`${from}>${to}`] ||= { tries: 0, right: 0, ema: 0.5 });
  m.tries++;
  if (ok) m.right++;
  m.ema = m.ema * 0.7 + (ok ? 0.3 : 0);
}

export function remember(ear, ok) {
  ear.recent = [...ear.recent, ok ? 1 : 0].slice(-10);
}

/** Moves tried so far, weakest first. */
export function movesTable(ear) {
  return Object.entries(ear.moves)
    .map(([key, m]) => ({ from: Number(key[0]), to: Number(key[2]), ...m }))
    .sort((a, b) => a.ema - b.ema || b.tries - a.tries);
}
