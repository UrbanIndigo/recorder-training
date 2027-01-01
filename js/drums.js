// A small synthesised drum kit, and a beat for each style of music.

/**
 * One bar (of 4/4, unless `meter` says) for each beat: [beat, drum, loudness]. Swung beats have
 * their off-beats two thirds of the way through, like the swung eighths.
 */
const T = 2 / 3;
const every = (beats, drum, loud) => beats.map((b, i) => [b, drum, Array.isArray(loud) ? loud[i % loud.length] : loud]);
export const BEATS_FOR = {
  pop: {
    name: 'Pop',
    bar: [...every([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 'hat', [0.8, 0.45]), [0, 'kick', 1], [2, 'kick', 0.9], [2.5, 'kick', 0.6], [1, 'snare', 0.85], [3, 'snare', 0.9]],
    fill: [[2, 'snare', 0.5], [2.5, 'snare', 0.6], [3.5, 'snare', 0.75]],
  },
  sixteens: {
    name: 'Straight sixteenths',
    bar: [...every(Array.from({ length: 16 }, (_, i) => i / 4), 'hat', [0.75, 0.25, 0.45, 0.25]), [0, 'kick', 1], [1.5, 'kick', 0.6], [2, 'kick', 0.85], [1, 'snare', 0.85], [3, 'snare', 0.9]],
    fill: [[3.25, 'snare', 0.4], [3.5, 'snare', 0.6], [3.75, 'snare', 0.75]],
  },
  shuffle: {
    name: 'Blues shuffle',
    bar: [...every([0, T, 1, 1 + T, 2, 2 + T, 3, 3 + T], 'hat', [0.8, 0.5]), [0, 'kick', 1], [2, 'kick', 0.9], [1 + T, 'kick', 0.45], [1, 'snare', 0.85], [3, 'snare', 0.9]],
    fill: [[2, 'snare', 0.5], [2 + T, 'snare', 0.6], [3 + T, 'snare', 0.8]],
  },
  swing: {
    name: 'Jazz swing',
    bar: [...every([0, 2], 'ride', 0.7), ...every([1, 3], 'ride', 0.9), ...every([1 + T, 3 + T], 'ride', 0.5), ...every([1, 3], 'hat', 0.6), ...every([0, 1, 2, 3], 'kick', 0.22)],
    fill: [[2 + T, 'snare', 0.35], [3 + T, 'snare', 0.5]],
  },
  bossa: {
    name: 'Bossa nova',
    bar: [...every([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 'hat', [0.55, 0.35]), ...every([0, 1.5, 2, 3.5], 'kick', [0.7, 0.45]), ...every([0, 1.5, 3], 'rim', 0.7)],
    bar2: [...every([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 'hat', [0.55, 0.35]), ...every([0, 1.5, 2, 3.5], 'kick', [0.7, 0.45]), ...every([1, 2.5], 'rim', 0.7)],
    fill: [],
  },
  waltz: {
    name: 'Waltz',
    meter: 3,
    bar: [[0, 'kick', 1], [1, 'snare', 0.4], [2, 'snare', 0.45], ...every([0, 1, 2], 'hat', [0.8, 0.5]), [2.5, 'hat', 0.35]],
    fill: [[1.5, 'snare', 0.4], [2.5, 'snare', 0.6]],
  },
};

/** The hits in one bar; the last bar of a run gets a little fill. */
export function drumBar(style, index, last = false) {
  const beat = BEATS_FOR[style] || BEATS_FOR.pop;
  const bar = index % 2 && beat.bar2 ? beat.bar2 : beat.bar;
  return last ? [...bar, ...beat.fill] : bar;
}

const noises = new WeakMap();
function noise(ctx) {
  if (!noises.has(ctx)) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(ctx, buffer);
  }
  return noises.get(ctx);
}

/** A gain that jumps to a level and dies away. */
function decay(ctx, time, level, seconds) {
  const g = ctx.createGain();
  g.gain.value = 0; // or the first sample can slip out at full volume
  g.gain.setValueAtTime(level, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
  g.connect(ctx.destination);
  return g;
}

function hiss(ctx, time, level, seconds, type, frequency) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  src.connect(f).connect(decay(ctx, time, level, seconds));
  src.start(time, 0, seconds + 0.02);
}

function tone(ctx, time, level, seconds, type, from, to = from) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, time);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, time + 0.09);
  osc.connect(decay(ctx, time, level, seconds));
  osc.start(time);
  osc.stop(time + seconds + 0.02);
}

const DRUMS = {
  kick(ctx, t, v) {
    tone(ctx, t, 0.55 * v, 0.24, 'sine', 140, 48);
    tone(ctx, t, 0.1 * v, 0.03, 'triangle', 420); // the beater, so it's heard on small speakers
  },
  snare(ctx, t, v) {
    hiss(ctx, t, 0.24 * v, 0.17, 'highpass', 1600);
    tone(ctx, t, 0.16 * v, 0.1, 'triangle', 210, 170);
  },
  hat: (ctx, t, v) => hiss(ctx, t, 0.1 * v, 0.05, 'highpass', 7500),
  ride(ctx, t, v) {
    hiss(ctx, t, 0.09 * v, 0.32, 'highpass', 6000);
    tone(ctx, t, 0.018 * v, 0.25, 'square', 3150);
  },
  rim: (ctx, t, v) => tone(ctx, t, 0.2 * v, 0.045, 'triangle', 1700, 1500),
};

/**
 * Schedule bars of a beat.
 * @param {{ctx: AudioContext, style: string, start: number, beat: number, bars: number}} o `beat` in seconds
 */
export function scheduleDrums({ ctx, style, start, beat, bars }) {
  const meter = BEATS_FOR[style].meter || 4;
  for (let b = 0; b < bars; b++) {
    for (const [at, drum, loud] of drumBar(style, b, b === bars - 1)) DRUMS[drum](ctx, start + (b * meter + at) * beat, loud);
  }
}

/** The beat for a style of piano music: straight if it's not being swung. */
export function beatForPiano(style, swing) {
  if (style === 'bossa') return 'bossa';
  if (style === 'jazz' || style === 'blues') return !swing ? 'sixteens' : style === 'jazz' ? 'swing' : 'shuffle';
  return 'pop';
}
