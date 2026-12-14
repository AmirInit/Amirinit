import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patterns} from '../lab/life.mjs';
import {decodeExperiment, encodeExperiment, MAX_EDITS, MAX_GENERATION} from '../lab/share.mjs';

const classic = {pattern: 'glider', generation: 0, snapshot: null, edits: []};
const calendar = {
  pattern: 'contributions', generation: 24, edits: ['2,5'],
  snapshot: {
    from: '2025-01-01', through: '2025-12-31', contributions: 24,
    cells: [[0,3,4], [2,5,3], [4,6,4]],
  },
};

test('classic patterns round-trip, with stable numeric edit ordering', () => {
  for (const pattern of Object.keys(patterns)) {
    const run = {...classic, pattern};
    assert.deepEqual(decodeExperiment(encodeExperiment(run)), run);
  }
  const input = {...classic, edits: ['10,1', '2,1', '-3,2', '2,-3']};
  const hash = encodeExperiment(input);
  assert.equal(hash, '#run=1.glider.0.-3,2.2,-3.2,1.10,1');
  assert.equal(input.edits[0], '10,1');
  assert.equal(encodeExperiment({...input, edits: [...input.edits].reverse()}), hash);
});

test('the v1 calendar preserves levels, partial weeks and runs of blank days', () => {
  const hash = '#run=1.contributions.24.2025-01-01.2025-12-31.24.G03y.2,5';
  assert.equal(encodeExperiment(calendar), hash);
  assert.deepEqual(decodeExperiment(hash), calendar);
  const shuffled = {...calendar.snapshot, cells: [...calendar.snapshot.cells].reverse()};
  assert.equal(encodeExperiment({...calendar, snapshot: shuffled}), hash);
});

test('a link contains the complete public seed without extra metadata or a network request', () => {
  const data = JSON.parse(readFileSync(new URL('../lab/seed.json', import.meta.url), 'utf8'));
  const {from, through, contributions, cells} = data;
  const run = {...calendar, snapshot: {from, through, contributions, cells}};
  const hash = encodeExperiment({...run, snapshot: data});
  assert.deepEqual(decodeExperiment(new URL(hash, 'https://example.org/').hash), run);
  assert.equal(encodeExperiment(run), hash);
});

test('empty, sparse and dense calendars fit alongside maximum edits and generation', () => {
  const all = Array.from({length: 372}, (_, i) => [Math.floor((i+6)/7), (i+6)%7, 1+i%4]);
  const edits = Array.from({length: MAX_EDITS}, (_, i) => `-128,${i-128}`);
  for (const cells of [[], [all.at(-1)], all]) {
    const snapshot = {from: '2024-01-06', through: '2025-01-11', contributions: Number.MAX_SAFE_INTEGER, cells};
    const run = {...calendar, snapshot, edits, generation: MAX_GENERATION};
    assert.deepEqual(decodeExperiment(encodeExperiment(run)), run);
  }
  const edge = {...classic, edits: ['-128,127', '127,-128']};
  assert.deepEqual(decodeExperiment(encodeExperiment(edge)), edge);
});

test('unknown anchors are ignored and malformed or excessive replays are rejected', () => {
  for (const hash of ['', '#rules', '#runner']) assert.equal(decodeExperiment(hash), null);
  for (const hash of [
    '#run', '#run=', '#run=2.glider.0', '#run=1.glider', '#run=1.constructor.0',
    '#run=1.glider.1e2', '#run=1.glider.NaN', '#run=1.glider.0.', '#run=1.glider.0.1,1.1,1',
    '#run=1.glider.0.12,4,3', '#run=1.glider.0.-129,0', '#run=1.glider.0.0,128',
    '#run=1.glider.0.1.1,2', '#run=1.glider.0.1,-0', '#run=1.glider.' + (MAX_GENERATION+1),
    '#run=1.glider.0' + Array.from({length: MAX_EDITS+1}, (_, i) => '.' + i + ',0').join(''),
    '#run=1.contributions.0.2025-02-30.2025-12-31.3.G',
    '#run=1.contributions.0.2025-01-01.2025-12-31.3.1',
    '#run=1.contributions.0.2025-01-01.2025-12-31.3.z',
    '#run=1.contributions.0.2025-01-01.2025-12-31.3.G0',
    '#run=1.contributions.0.2025-01-01.2025-12-31.0.G',
    '#run=1.contributions.0.' + '0'.repeat(100000),
  ]) assert.throws(() => decodeExperiment(hash), /Invalid/, hash.slice(0, 100));
});
