const DAY = 86400000;

function parseDay(value) {
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error('Invalid calendar date');
  }
  return time;
}

export function validateSnapshot(data) {
  if (!data || !Array.isArray(data.cells) || data.cells.length > 372 ||
      !Number.isSafeInteger(data.contributions) || data.contributions < data.cells.length) {
    throw new Error('Invalid calendar snapshot');
  }
  const start = parseDay(data.from), last = parseDay(data.through);
  const days = (last-start)/DAY + 1;
  if (days < 350 || days > 372) throw new Error('Invalid calendar range');
  const firstSunday = start - new Date(start).getUTCDay()*DAY;
  const ids = new Set();
  for (const cell of data.cells) {
    if (!Array.isArray(cell) || cell.length !== 3 || !cell.every(Number.isInteger)) {
      throw new Error('Invalid calendar cell');
    }
    const [week, day, level] = cell;
    const date = firstSunday + (7*week+day)*DAY;
    if (day < 0 || day > 6 || level < 1 || level > 4 || date < start || date > last) {
      throw new Error('Invalid calendar cell');
    }
    if (ids.has(date)) throw new Error('Duplicate calendar cell');
    ids.add(date);
  }
  return data;
}

export async function readSnapshot(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(3500)});
  if (!response.ok) throw new Error('Snapshot unavailable');
  return validateSnapshot(await response.json());
}

// Calendar columns begin on Sunday, even if the first week is partial.
export function dayAt(snapshot, [x, y]) {
  const first = parseDay(snapshot.from);
  const date = first + (x*7 + y - new Date(first).getUTCDay()) * DAY;
  return y < 0 || y > 6 || date < first || date > parseDay(snapshot.through) ? null : new Date(date);
}
