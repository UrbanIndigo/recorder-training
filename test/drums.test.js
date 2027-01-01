import test from 'node:test';
import assert from 'node:assert/strict';
import { BEATS_FOR, drumBar, beatForPiano } from '../js/drums.js';
import { PROGRESSIONS, beatForLoop } from '../js/chord-loop.js';
import { swung } from '../js/piano.js';

test('beats fit in the bar, mark beat 1, and never double a drum', () => {
  for (const style of Object.keys(BEATS_FOR)) for (const index of [0, 1]) for (const last of [false, true]) {
    const bar = drumBar(style, index, last);
    assert.ok(bar.every(([at, , loud]) => at >= 0 && at < (BEATS_FOR[style].meter || 4) && loud > 0 && loud <= 1), style);
    assert.ok(bar.some(([at]) => at === 0));
    assert.equal(new Set(bar.map(([at, drum]) => `${at}${drum}`)).size, bar.length, `${style} ${last}`);
  }
});

test('swung beats land with the swung eighths', () => {
  for (const style of ['swing', 'shuffle']) for (const [at] of drumBar(style, 0, true)) {
    const f = at % 1;
    assert.ok(f < 1e-9 || Math.abs(f - swung(0.5, true)) < 1e-9);
  }
});

test('each style gets its own beat, straight when the music is straight', () => {
  assert.equal(beatForPiano('jazz', true), 'swing');
  assert.equal(beatForPiano('blues', true), 'shuffle');
  assert.equal(beatForPiano('jazz', false), 'sixteens');
  assert.equal(beatForPiano('bossa', false), 'bossa');
  for (const p of PROGRESSIONS) assert.equal(BEATS_FOR[beatForLoop(p)].meter || 4, p.meter || 4);
});
