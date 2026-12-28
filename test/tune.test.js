import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuneScale, generateTune, followTargets, Follower, matchedA4, consistentOffset, KEYS, HOLD_SECONDS } from '../js/tune.js';
import { RECORDERS } from '../js/recorders.js';

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

test('scales fit the recorder and are in the key', () => {
  for (const rec of Object.values(RECORDERS)) {
    for (const key of KEYS) {
      for (const range of ['3', '5', 'octave', 'wide']) {
        const { tonic, notes } = tuneScale(rec, key.id, range);
        assert.equal(((tonic - key.pc) % 12 + 12) % 12, 0);
        assert.equal(notes.length, { 3: 3, 5: 5, octave: 8, wide: 10 }[range], `${rec.id} ${key.id} ${range}`);
        for (const m of notes) {
          assert.ok(m >= rec.lowest && m <= rec.lowest + 21, `${m} on ${rec.id}`);
          assert.ok([0, 2, 4, 5, 7, 9, 11].includes((((m - tonic) % 12) + 12) % 12));
        }
      }
    }
  }
});

test('soprano C major starts on the bottom C', () => {
  const { tonic, notes } = tuneScale(RECORDERS.soprano, 'C', '5');
  assert.equal(tonic, 72);
  assert.deepEqual(notes, [72, 74, 76, 77, 79]);
  // Treble (alto) in F: bottom F.
  assert.deepEqual(tuneScale(RECORDERS.alto, 'F', '3').notes, [65, 67, 69]);
});

test('bigger ranges stay low: D major on the treble runs F♯ to F♯ around the home D', () => {
  const { tonic, notes } = tuneScale(RECORDERS.alto, 'D', 'octave');
  assert.equal(tonic, 74);
  assert.deepEqual(notes, [66, 67, 69, 71, 73, 74, 76, 78]);
});

test('tunes use only scale notes, end on the home note and keep ties', () => {
  for (let seed = 1; seed < 60; seed++) {
    const t = generateTune({ recorder: RECORDERS.alto, keyId: 'G', range: 'octave', level: 1 + (seed % 9), bars: 4, random: seeded(seed) });
    const sounding = t.events.filter((e) => !e.rest);
    for (const e of sounding) assert.ok(t.scale.includes(e.midi), `seed ${seed}: ${e.midi}`);
    const last = sounding.filter((e) => !e.tied).at(-1);
    assert.equal(((last.midi - t.tonic) % 12 + 12) % 12, 0, `seed ${seed} ends at home`);
    t.events.forEach((e, i) => {
      if (e.tied) assert.equal(e.midi, t.events[i - 1].midi);
    });
  }
});

test('tunes move mostly by step', () => {
  let steps = 0;
  let total = 0;
  for (let seed = 1; seed < 40; seed++) {
    const t = generateTune({ recorder: RECORDERS.soprano, keyId: 'C', range: 'wide', level: 3, bars: 4, random: seeded(seed) });
    const notes = followTargets(t).map((n) => t.scale.indexOf(n.midi));
    for (let i = 1; i < notes.length; i++) {
      total++;
      if (Math.abs(notes[i] - notes[i - 1]) <= 1) steps++;
    }
  }
  assert.ok(steps / total > 0.55, `${steps}/${total}`);
});

test('follow targets merge tied notes', () => {
  const ex = { events: [{ midi: 72, beat: 0 }, { midi: 72, beat: 1, tied: true }, { rest: true, beat: 2 }, { midi: 74, beat: 3 }] };
  assert.deepEqual(followTargets(ex), [
    { idx: 0, midi: 72, beat: 0, also: [1] },
    { idx: 3, midi: 74, beat: 3, also: [] },
  ]);
});

function hold(f, t0, midi, secs = 0.3) {
  const out = [];
  for (let t = t0; t < t0 + secs; t += 0.02) {
    const r = f.push(t, midi);
    if (r) out.push(r);
  }
  return out;
}

test('follower: hits, wrong notes, and repeated notes need a new attack', () => {
  const f = new Follower([{ midi: 72 }, { midi: 72 }, { midi: 74 }]);
  assert.deepEqual(hold(f, 0, 72.2).map((r) => r.kind), ['hit']);
  // Still holding the same note: doesn't count for the repeat.
  assert.deepEqual(hold(f, 0.3, 72.1), []);
  f.push(0.7, null); // tongue
  assert.deepEqual(hold(f, 0.72, 72).map((r) => r.kind), ['hit']);
  const wrong = hold(f, 1.1, 76);
  assert.equal(wrong.length, 1);
  assert.equal(wrong[0].kind, 'wrong');
  assert.equal(wrong[0].played, 76);
  // Slur to the right note: counts.
  const right = hold(f, 1.4, 74);
  assert.equal(right[0].kind, 'hit');
  assert.equal(right[0].clean, false);
  assert.ok(f.done);
  assert.deepEqual(f.summary(), { total: 3, clean: 2, wrongs: 1, score: 67 });
});

test('follower ignores blips shorter than the hold time', () => {
  const f = new Follower([{ midi: 72 }]);
  assert.deepEqual(hold(f, 0, 79, HOLD_SECONDS * 0.6), []);
  assert.equal(f.wrongs, 0);
});

test('matching the tuning: a 440 recorder read against 415 goes back to 440', () => {
  const heard = 77 + 12 * Math.log2(440 / 415); // F, reads as F sharp
  assert.equal(Math.round(heard), 78);
  assert.equal(matchedA4(heard, 77, 415), 440);
  assert.equal(matchedA4(77.7, 77, 440), 458);
  assert.equal(matchedA4(79, 77, 440), null); // a whole tone: a different note
});

test('forgiving a mistuned note clears its wrong tries only', () => {
  const f = new Follower([{ midi: 72 }, { midi: 74 }]);
  hold(f, 0, 76);
  hold(f, 0.4, 72);
  assert.equal(hold(f, 0.8, 75)[0].midi, 75);
  f.forgive();
  assert.equal(hold(f, 1.2, 74)[0].clean, true);
  assert.deepEqual(f.summary(), { total: 2, clean: 1, wrongs: 1, score: 50 });
});

test('a consistent offset is the tuning; varied mistakes are the player', () => {
  const run = (offs, wants = [72, 74, 76, 77, 79, 72]) => consistentOffset(offs.map((o, i) => ({ heard: wants[i] + o, want: wants[i] })));
  assert.ok(Math.abs(run([1, 1.05, 0.95, 1, 1.1, 1]) - 1) < 0.1);
  assert.ok(run([1.47, 1.5, 1.4, 1.45, 1.5, -2]) > 1.4); // one real mistake as well
  assert.equal(run([0, 0.1, 0, -0.1, 0, 0]), null); // in tune
  assert.equal(run([1, 0, 0, 1, 0, 2]), null); // some wrong notes
  assert.equal(run([1, 1, 1, 1], [72, 72, 74, 74]), null); // not enough different notes
  assert.equal(run([2, 2, 2, 2, 2, 2]), null); // a whole tone: not tuning
});

test('the key signature replaces the signs beside the notes', async () => {
  const { accidentalsFor } = await import('../js/notation.js');
  const { writtenMidi } = await import('../js/recorders.js');
  for (const rec of Object.values(RECORDERS)) {
    for (const key of KEYS) {
      const t = generateTune({ recorder: rec, keyId: key.id, range: 'wide', level: 3, bars: 8, random: seeded(7) });
      assert.deepEqual(t.keySig, key.signs);
      assert.equal(accidentalsFor(t, (m) => writtenMidi(rec, m)).size, 0, `${rec.id} ${key.id}`);
    }
  }
  // A note outside the key still gets its sign: F natural in G major, then F sharp again.
  const ex = { keySig: ['F♯'], events: [66, 65, 66].map((midi) => ({ midi, bar: 0 })) };
  assert.deepEqual([...accidentalsFor(ex, (m) => m)], [[1, '♮'], [2, '♯']]);
});

test('follower: a wobble in a note is not a second note', () => {
  const f = new Follower([{ midi: 72 }, { midi: 72 }, { midi: 74 }]);
  assert.equal(hold(f, 0, 72)[0].kind, 'hit');
  f.push(0.31, null); // a moment's dropout
  assert.deepEqual(hold(f, 0.33, 72), []);
  for (const t of [0.64, 0.66]) f.push(t, 77); // a blip to another pitch
  assert.deepEqual(hold(f, 0.68, 72), []);
  assert.equal(f.pos, 1);
  f.push(1.0, null); // a real break
  assert.equal(hold(f, 1.08, 72)[0].kind, 'hit');
  // The tail of that note after a short break isn't a wrong go at the next.
  assert.deepEqual(hold(f, 1.48, 72), []);
  assert.equal(f.wrongs, 0);
  assert.equal(hold(f, 1.78, 74)[0].clean, true);
});
