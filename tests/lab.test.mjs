import test from 'node:test';
import assert from 'node:assert/strict';
import {step, signature, growth, classify, patterns, toSet, Experiment, distance} from '../lab/life.mjs';
import {layout, hitTest} from '../lab/draw.mjs';
import {validateSnapshot, dayAt} from '../lab/calendar.mjs';
import {encodeExperiment, decodeExperiment} from '../lab/share.mjs';
import './impact.cases.mjs';
import './share.cases.mjs';

test('canonical still life, oscillator and glider on an unbounded plane', () => {
  const block = toSet(patterns.block), blinker = toSet(patterns.blinker), glider = toSet(patterns.glider);
  assert.equal(signature(step(block)), signature(block));
  assert.equal(signature(step(step(blinker))), signature(blinker));
  let next = glider;
  for (let i=0;i<4;i++) next=step(next);
  assert.equal(signature(next), signature(toSet(patterns.glider.map(([x,y])=>[x+1,y+1]))));
  assert.equal(step(new Set()).size, 0);
});

test('growth and exact repeated-state detection distinguish moving patterns', () => {
  assert.equal(growth(0, 4), null);
  assert.equal(growth(4, 6), .5);
  assert.equal(growth(4, 0), -1);
  const block = toSet(patterns.block), blink = toSet(patterns.blinker), phase = step(blink);
  assert.equal(classify(new Set(), block, 1, new Map()), 'Extinct');
  assert.equal(classify(block, block, 1, new Map([[signature(block), 0]])), 'Still life');
  assert.equal(classify(blink, phase, 2, new Map([[signature(blink), 0]])), 'Exact cycle · period 2');
  assert.equal(classify(blink, phase, 4, new Map([[signature(blink), 2]])), 'Exact cycle · period 2');
  let glider = toSet(patterns.glider), moving = glider;
  for (let i=0;i<4;i++) moving=step(moving);
  assert.equal(classify(moving, step(step(step(glider))), 4, new Map([[signature(glider), 0]])), 'Evolving');
});

test('a one-cell edit can converge again without touching the original', () => {
  const run = new Experiment(patterns.block);
  const baseline = run.frames.map(f => signature(f.reference));
  assert.equal(run.frames.length, 25);
  run.toggle('1,1');
  assert.equal(run.comparing, true);
  assert.equal(run.at(0).difference, 1);
  assert.equal(run.at(0).live.size, 3);
  assert.equal(run.at(1).growth, 1/3);
  assert.equal(run.at(1).difference, 0);
  assert.equal(run.at(2).state, 'Still life');
  assert.deepEqual(run.frames.map(f => signature(f.reference)), baseline);
  run.toggle('1,1');
  assert.equal(run.comparing, false);
  assert.deepEqual(run.frames.map(f => signature(f.live)), baseline);
});

test('equal populations can occupy different positions', () => {
  const blinker = toSet(patterns.blinker);
  assert.equal(distance(blinker, step(blinker)), 4);
  const run = new Experiment([]);
  assert.equal(run.at(0).state, 'Extinct');
  run.toggle('-4,1');
  assert.equal(run.at(1).growth, -1);
  assert.equal(run.at(2).growth, null);
  assert.equal(run.at(1).difference, 0);
});

test('history stays bounded, replay preserves the seed, and cycles remain exact', () => {
  const run = new Experiment(patterns.glider);
  for (let i = 0; i < 1010; i++) run.extend();
  assert.equal(run.seen.size, 1000);
  assert.equal(run.frames.length, 240);
  assert.equal(run.at(0), undefined);
  assert.equal(run.at(1034).state, 'Evolving');
  run.rebuild();
  assert.equal(signature(run.at(0).live), signature(toSet(patterns.glider)));
  const cycle = new Experiment(patterns.blinker);
  assert.equal(cycle.at(24).state, 'Exact cycle · period 2');
  assert.equal(cycle.at(2).growth, 0);
});

test('calendar validation handles partial weeks and malformed public data', () => {
  const data = {from: '2025-01-01', through: '2025-12-31', contributions: 6, cells: [[0,3,1], [52,3,4]]};
  assert.equal(validateSnapshot(data), data);
  for (const patch of [
    {cells:[[0,2,1]]}, {cells:[[52,4,2]]}, {cells:[[1,7,1]]}, {cells:[[1,3,5]]},
    {cells:[[1,3,1],[1,3,2]]}, {from: '2025-02-30'}, {through:'2025-01-02'}, {contributions:1},
  ]) assert.throws(() => validateSnapshot({...data, ...patch}), /calendar/);
});

test('the board fits its cells, keeps a steady view and maps taps to coordinates', () => {
  for (const width of [258, 680, 1080]) {
    const points = new Set(['-3,1', '3,-1', '53,7']);
    const view = layout(width, 240, points, true);
    const {x, y, pitch, cols, rows, ox, oy} = view;
    assert.equal(layout(width, 240, new Set(['3,2']), true, view), view);
    assert.notEqual(layout(width, 240, new Set(['123,0']), true, view), view);
    assert.equal(hitTest(view, -1, -1), null);
    for (const cell of points) {
      const [i,j] = cell.split(',').map(Number);
      assert.ok(i >= x && i < x+cols && j >= y && j < y+rows);
      assert.deepEqual(hitTest(view, ox+(i-x+.5)*pitch, oy+(j-y+.5)*pitch), [i,j]);
    }
  }
});

test('selecting a date honors partial weeks and ignores the surrounding grid', () => {
  const calendar = {from: '2025-01-01', through: '2025-12-31'};
  assert.equal(dayAt(calendar, [0, 3]).toISOString().slice(0, 10), calendar.from);
  assert.equal(dayAt(calendar, [1, 0]).toISOString().slice(0, 10), '2025-01-05');
  assert.equal(dayAt(calendar, [52, 3]).toISOString().slice(0, 10), calendar.through);
  for (const point of [[0, 2], [1, -1], [1, 7], [52, 4]]) assert.equal(dayAt(calendar, point), null);
});

test('shared changes reproduce both branches after the initial 25 frames', () => {
  const first = new Experiment(patterns.glider);
  first.toggle('0,1');
  first.toggle('-1,2');
  first.toggle('2,1');
  const original = {pattern:'glider', edits:first.edits, generation:87};
  const restored = decodeExperiment(encodeExperiment(original));
  const second = new Experiment(patterns[restored.pattern], restored.edits);
  for (const run of [first, second]) {
    while (run.frames.at(-1).generation < restored.generation) run.extend();
  }
  assert.deepEqual(second.at(0), first.at(0));
  assert.deepEqual(second.at(87), first.at(87));
  assert.equal(second.original.size, 5);
});
