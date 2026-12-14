import test from 'node:test';
import assert from 'node:assert/strict';
import {strongestDay} from '../lab/impact.mjs';
import {distance, key, step, toSet} from '../lab/life.mjs';

// Independent oracle using the ordinary unbounded simulator for every run.
function reference(cells) {
  function evolve(live) {
    for (let g = 0; g < 24; g++) live = step(live);
    return live;
  }
  const original = evolve(toSet(cells));
  let best = null;
  for (const [x, y] of [...cells].sort(([x, y], [a, b]) => (7*x+y) - (7*a+b))) {
    const cell = key(x, y);
    const edited = toSet(cells);
    edited.delete(cell);
    const difference = distance(original, evolve(edited));
    if (!best || difference > best.difference) best = {cell, difference, generation: 24};
  }
  return best;
}

test('empty calendars have no candidate, and converging edits use chronological ties', () => {
  assert.equal(strongestDay([]), null);
  const cells = Object.freeze([[10,0,4], [2,6,2], [2,2,1]]);
  assert.deepEqual(strongestDay(cells), {cell: '2,2', difference: 0, generation: 24});
});

test('removing a day from a blinker scores the exact state at generation 24', () => {
  const cells = [[2,0,3], [0,0,1], [1,0,4]];
  assert.deepEqual(strongestDay(cells), {cell: '0,0', difference: 3, generation: 24});
});

test('a glider leaving the calendar and edits at both boundaries match unbounded Life', () => {
  const cells = [[52,6,4], [51,6,2], [52,5,1], [51,4,2], [50,6,1],
    [0,0,1], [0,1,2], [1,0,1], [1,1,1], [2,0,3], [2,2,1], [0,3,4]];
  const expected = reference(cells);
  assert.deepEqual(strongestDay(cells), expected);
  assert.deepEqual(strongestDay(cells.reverse().map(([x,y]) => [x,y,1])), expected);
});

test('overlapping neighborhoods agree with an exhaustive position-by-position comparison', () => {
  const cells = [];
  for (let i = 0; i < 65; i++) {
    if ((i*i + 19*i + 3) % 23 < 12) cells.push([Math.floor(i/7), i%7, i%4+1]);
  }
  assert.deepEqual(strongestDay(cells), reference(cells));
});
