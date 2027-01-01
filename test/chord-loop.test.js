import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRESSIONS, progressionById, chordsInKey, barCount, meterOf, voiceLoop, nextLoopKey, shownAs } from '../js/chord-loop.js';
import { CHORD_TYPES } from '../js/chords.js';

const symbols = (id, pc) => chordsInKey(progressionById(id), pc).map((c) => c.symbol).join(' ');

test('progressions come out right in their usual keys', () => {
  assert.equal(symbols('axis', 0), 'C G Am F');
  assert.equal(symbols('canon', 2), 'D A Bm F♯m G D G A');
  assert.equal(symbols('andalusian', 9), 'Am G F E');
  assert.equal(symbols('251', 0), 'Dm7 G7 Cmaj7 Cmaj7');
  assert.equal(symbols('autumn', 4), 'Am7 D7 Gmaj7 Cmaj7 F♯ø7 B7 Em7 Em7');
  assert.equal(symbols('flyme', 0), 'Am7 Dm7 G7 Cmaj7 Fmaj7 Bø7 E7 Am7');
  assert.equal(symbols('bluebossa', 0), 'Cm7 Cm7 Fm7 Fm7 Dø7 G7 Cm7 Cm7 E♭m7 A♭7 D♭maj7 D♭maj7 Dø7 G7 Cm7 Cm7');
  assert.equal(symbols('rhythm', 10), 'B♭maj7 Gm7 Cm7 F7 Dm7 G7 Cm7 F7');
});

test('and are spelled for the key when moved', () => {
  assert.equal(symbols('axis', 1), 'D♭ A♭ B♭m G♭');
  assert.equal(symbols('axis', 11), 'B F♯ G♯m E');
  assert.equal(symbols('251', 6), 'G♯m7 C♯7 F♯maj7 F♯maj7');
});

test('every progression in every key: full bars, real chords, playable hands', () => {
  for (const p of PROGRESSIONS) for (let pc = 0; pc < 12; pc++) {
    const chords = chordsInKey(p, pc);
    assert.equal(chords.reduce((s, c) => s + c.beats, 0), barCount(p) * meterOf(p));
    assert.equal(barCount(p) % 4, 0);
    const voices = voiceLoop(chords);
    chords.forEach((c, i) => {
      assert.ok(!/undefined|NaN/.test(c.symbol + c.tones.map((t) => t.name)));
      assert.deepEqual(c.tones.map((t) => (t.pc - c.tones[0].pc + 12) % 12), CHORD_TYPES[c.type].tones.map(([s]) => s % 12));
      const { bass, right } = voices[i];
      assert.equal(bass % 12, c.bass.pc);
      assert.deepEqual(new Set(right.map((m) => m % 12)), new Set(c.tones.map((t) => t.pc)));
      assert.ok(right.every((m, k) => !k || m > right[k - 1]) && right.at(-1) - right[0] < 12 && right[0] > bass);
      if (i) assert.ok(Math.abs(right[0] - voices[i - 1].right[0]) <= 7, `${p.id} ${c.symbol}`);
    });
  }
});

test('Piano Man walks down in the bass, in any key', () => {
  assert.equal(symbols('pianoman', 0), 'C G/B F/A C/G F C/E D7 G C G/B F/A C/G F G7 C C');
  assert.equal(symbols('pianoman2', 0), 'Am Am/G D7/F♯ F Am Am/G D7/F♯ G7');
  assert.equal(symbols('pianoman2', 5), 'Dm Dm/C G7/B B♭ Dm Dm/C G7/B C7');
  assert.deepEqual(chordsInKey(progressionById('pianoman'), 2).slice(0, 7).map((c) => c.bass.name), ['D', 'C♯', 'B', 'A', 'G', 'F♯', 'E']);
  assert.equal(chordsInKey(progressionById('pianoman'), 0)[1].beat, 3);
});

test('key orders', () => {
  const all = (order) => { const seen = [0]; while (seen.length < 12) seen.push(nextLoopKey(seen.at(-1), order)); return new Set(seen).size; };
  assert.equal(nextLoopKey(0, 'fourths'), 5);
  assert.equal(all('fourths'), 12);
  assert.equal(all('semitone'), 12);
  assert.equal(nextLoopKey(0, 'unknown', [5, 10]), 3);
  assert.equal(nextLoopKey(0, 'unknown', [...Array(12).keys()]), 5);
  for (let i = 0; i < 50; i++) assert.notEqual(nextLoopKey(4, 'random'), 4);
});

test('names hide when they should', () => {
  assert.equal(shownAs('first', 0, false), 'names');
  assert.equal(shownAs('first', 1, false), 'hidden');
  assert.equal(shownAs('nothing', 0, true), 'names');
  assert.equal(shownAs('numbers', 3, false), 'numbers');
});
