// A simple piano-like tone, for playing chords and piano music.

import { midiToFreq } from './music.js?v=5.9';

const PARTIALS = [[1, 1], [2, 0.4], [3, 0.15], [4, 0.08]];

/** Schedule a note that rings and dies away, and stops when it's let go. */
export function schedulePiano(ctx, midi, time, seconds, a4 = 440, volume = 0.18) {
  const out = ctx.createGain();
  const end = time + Math.max(0.12, seconds);
  out.gain.setValueAtTime(0.0001, time);
  out.gain.linearRampToValueAtTime(volume, time + 0.01);
  out.gain.setTargetAtTime(0.0001, time + 0.01, 0.55);
  const damp = ctx.createGain();
  damp.gain.setValueAtTime(1, end - 0.06);
  damp.gain.linearRampToValueAtTime(0, end);
  out.connect(damp).connect(ctx.destination);
  for (const [mult, level] of PARTIALS) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = midiToFreq(midi, a4) * mult;
    g.gain.value = level;
    osc.connect(g).connect(out);
    osc.start(time);
    osc.stop(end + 0.02);
  }
}
