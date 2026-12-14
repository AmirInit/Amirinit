// Exact Conway B3/S23 on an unbounded plane. Coordinates are integer pairs.
export const key = (x, y) => `${x},${y}`;
export const parse = cell => cell.split(',').map(Number);

export function step(live) {
  const neighbors = new Map();
  for (const cell of live) {
    const [x, y] = parse(cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const neighbor = key(x + dx, y + dy);
      neighbors.set(neighbor, (neighbors.get(neighbor) || 0) + 1);
    }
  }
  return new Set([...neighbors].filter(([cell, n]) => n === 3 || (n === 2 && live.has(cell))).map(([cell]) => cell));
}

export function signature(live) {
  return [...live].sort().join(';');
}

export function growth(previous, current) {
  return previous === 0 ? null : (current - previous) / previous;
}

export function classify(live, previous, generation, seen) {
  if (!live.size) return 'Extinct';
  const state = signature(live);
  if (state === signature(previous)) return 'Still life';
  if (seen.has(state)) return `Exact cycle · period ${generation - seen.get(state)}`;
  return 'Evolving';
}

export const patterns = {
  glider: [[1,0],[2,1],[0,2],[1,2],[2,2]],
  blinker: [[0,0],[1,0],[2,0]],
  block: [[0,0],[1,0],[0,1],[1,1]],
  pentomino: [[1,0],[2,0],[0,1],[1,1],[1,2]],
  acorn: [[1,0],[3,1],[0,2],[1,2],[4,2],[5,2],[6,2]],
};
export const toSet = cells => new Set(cells.map(([x,y]) => key(x,y)));

// Count occupied positions that differ, including swaps with no net growth.
export function distance(a, b) {
  let different = a.size + b.size;
  for (const cell of a) if (b.has(cell)) different -= 2;
  return different;
}

export class Experiment {
  constructor(cells, edits = []) {
    this.original = toSet(cells);
    this.seed = new Set(this.original);
    // Restore the complete seed before constructing any generations.
    for (const cell of edits) this.flip(cell);
    this.rebuild();
  }

  get edits() {
    return [...new Set([...this.original, ...this.seed])]
      .filter(cell => this.original.has(cell) !== this.seed.has(cell));
  }

  flip(cell) {
    if (!this.seed.delete(cell)) this.seed.add(cell);
  }

  toggle(cell) {
    this.flip(cell);
    this.rebuild();
  }

  rebuild() {
    const difference = distance(this.seed, this.original);
    this.comparing = difference > 0;
    this.seen = new Map([[signature(this.seed), 0]]);
    this.frames = [{
      generation: 0, live: new Set(this.seed), reference: this.original,
      state: this.seed.size ? 'Ready' : 'Extinct', difference, growth: null,
    }];
    // The same 25 generations as the profile are immediately seekable.
    for (let i = 0; i < 24; i++) this.extend();
  }

  extend() {
    const last = this.frames.at(-1);
    const generation = last.generation + 1;
    const live = step(last.live);
    const reference = this.comparing ? step(last.reference) : live;
    const state = classify(live, last.live, generation, this.seen);
    const id = signature(live);
    this.seen.delete(id);
    this.seen.set(id, generation);
    if (this.seen.size > 1000) this.seen.delete(this.seen.keys().next().value);
    this.frames.push({
      generation, live, reference, state,
      difference: this.comparing ? distance(live, reference) : 0,
      growth: growth(last.live.size, live.size),
    });
    if (this.frames.length > 240) this.frames.shift();
  }

  at(generation) {
    return this.frames[generation - this.frames[0].generation];
  }
}
