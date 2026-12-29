import test from 'node:test';
import assert from 'node:assert/strict';
import { EAR_KEYS, EAR_LEVELS, chordIn, voiceChords, newEar, nextProgression, nextKey, markAnswer, movesTable } from '../js/chord-ear.js';

function seeded(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const names = (key) => [1, 2, 3, 4, 5, 6].map((d) => chordIn(key, d).name).join(' ');

test('the chords of each key are spelled for that key', () => {
  assert.equal(names('C'), 'C Dm Em F G Am');
  assert.equal(names('D'), 'D Em F♯m G A Bm');
  assert.equal(names('B'), 'B C♯m D♯m E F♯ G♯m');
  assert.equal(names('D♭'), 'D♭ E♭m Fm G♭ A♭ B♭m');
  assert.equal(names('F♯'), 'F♯ G♯m A♯m B C♯ D♯m');
});

test('voicings hold just the chord, root in the bass, moving smoothly', () => {
  for (const key of EAR_KEYS) {
    const run = [1, 6, 4, 5, 2, 3, 1];
    const v = voiceChords(key, run);
    v.forEach((notes, i) => {
      const c = chordIn(key, run[i]);
      assert.equal(notes[0] % 12, c.pc);
      assert.deepEqual(new Set(notes.map((n) => (n - c.pc + 12) % 12)), new Set([0, c.minor ? 3 : 4, 7]));
      assert.ok(notes[0] >= 40 && notes[0] < notes[1] && notes[3] <= 76, `${key} ${notes}`);
      if (i) assert.ok(Math.abs(notes[3] - v[i - 1][3]) <= 7);
    });
  }
});

test('runs start at home, use only the chosen chords and never repeat one', () => {
  for (const level of EAR_LEVELS) for (let length = 1; length <= 4; length++) for (let i = 0; i < 30; i++) {
    const p = nextProgression({ ...newEar(), level: level.id, length }, null, seeded(i));
    assert.equal(p.length, length + 1);
    assert.equal(p[0], 1);
    p.forEach((x, k) => k && assert.ok(level.degrees.includes(x) && x !== p[k - 1]));
  }
});

test('marking learns each move, but not after a wrong chord', () => {
  const ear = newEar();
  assert.deepEqual(markAnswer(ear, [1, 6, 4, 5], [6, 5, 5]), [true, false, true]);
  assert.deepEqual(Object.keys(ear.moves), ['1>6', '6>4']);
  assert.deepEqual([movesTable(ear)[0].from, movesTable(ear)[0].to], [6, 4]);
  assert.deepEqual(ear.recent, [0]);
});

test('weak moves come up more, and the key only changes if asked', () => {
  const ear = { ...newEar(), level: 3, moves: { '1>6': { tries: 9, right: 0, ema: 0 }, '1>4': { tries: 9, right: 9, ema: 1 }, '1>5': { tries: 9, right: 9, ema: 1 } } };
  const random = seeded(3);
  const n = Array.from({ length: 400 }, () => nextProgression(ear, null, random)[1]).filter((x) => x === 6).length;
  assert.ok(n > 200, `${n}`);
  assert.equal(nextKey({ ...ear, key: 'G' }, 'G', random), 'G');
  for (let i = 0; i < 20; i++) assert.notEqual(nextKey({ ...ear, keys: 'change' }, 'G', random), 'G');
});
