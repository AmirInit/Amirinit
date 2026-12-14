// Life can spread at most one square per generation. One more square of
// padding lets us read all eight neighbors without wrapping at any edge.
const generation = 24;
const pad = generation + 1;

function nextCell(board, i, width) {
  const above = i - width, below = i + width;
  const n = board[above-1] + board[above] + board[above+1] +
            board[i-1] + board[i+1] +
            board[below-1] + board[below] + board[below+1];
  return n === 3 || (n === 2 && board[i]) ? 1 : 0;
}

// Given validated calendar triples, rank single-day removals by the number
// of positions whose state differs at generation 24. Earliest day wins ties.
export function strongestDay(cells) {
  if (!cells.length) return null;
  const days = [...cells].sort(([x, y], [a, b]) => x - a || y - b);
  const width = days.at(-1)[0] + 1 + 2*pad, height = 7 + 2*pad;
  const size = width * height;
  const seed = new Uint8Array(size);
  for (const [x, y] of days) seed[(y+pad)*width + x+pad] = 1;

  // Every removal shares the same original run.
  const original = [seed];
  for (let g = 1; g <= generation; g++) {
    const board = new Uint8Array(size);
    for (let y = 1; y < height-1; y++) {
      for (let i = y*width+1; i < (y+1)*width-1; i++) {
        board[i] = nextCell(original[g-1], i, width);
      }
    }
    original.push(board);
  }

  const a = new Uint8Array(size), b = new Uint8Array(size);
  function score(x, y) {
    let current = a, next = b;
    current.set(seed);
    current[y*width + x] = 0;
    let left = x, right = x, top = y, bottom = y, difference = 0;
    for (let g = 1; g <= generation; g++) {
      // Outside the previous differences plus a one-cell halo, both runs
      // have identical neighborhoods. Reuse the original there.
      const reference = original[g];
      next.set(reference);
      const x0 = left-1, x1 = right+1, y0 = top-1, y1 = bottom+1;
      left = width;
      top = height;
      right = bottom = difference = 0;
      for (let row = y0; row <= y1; row++) {
        for (let col = x0; col <= x1; col++) {
          const i = row*width + col;
          next[i] = nextCell(current, i, width);
          if (next[i] === reference[i]) continue;
          difference++;
          left = Math.min(left, col);
          right = Math.max(right, col);
          top = Math.min(top, row);
          bottom = Math.max(bottom, row);
        }
      }
      if (!difference) return 0;
      [current, next] = [next, current];
    }
    return difference;
  }

  let best = null;
  for (const [x, y] of days) {
    const difference = score(x+pad, y+pad);
    if (!best || difference > best.difference) best = {cell: `${x},${y}`, difference, generation};
  }
  return best;
}
