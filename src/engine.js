// Nonogram engine — pure, DOM-free. Pictures are original pixel art drawn
// for 718labs. Win = every row/column filled runs match the clues.

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const P = (name, rows) => ({ name, size: rows.length, rows });

export const PICTURES = {
  5: [
    P("Heart", [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."]),
    P("Star", ["..X..", "..X..", "XXXXX", ".XXX.", "XX.XX"]),
    P("House", ["..X..", ".XXX.", "XXXXX", ".X.X.", ".XXX."]),
    P("Cat", ["X...X", "XX.XX", "XXXXX", "X.X.X", ".XXX."]),
    P("Mushroom", [".XXX.", "XXXXX", "XX.XX", "..X..", "..X.."]),
    P("Boat", ["..X..", "..XX.", "..X..", "XXXXX", ".XXX."]),
    P("Fish", [".XX..", "XXXXX", "XX.XX", ".XX..", "..X.."]),
    P("Key", [".XX..", "X..X.", ".XX..", "..X..", "..XX."]),
  ],
  10: [
    P("Rocket", [
      "....XX....", "...XXXX...", "...X..X...", "...XXXX...", "...XXXX...",
      "..XXXXXX..", ".XXX..XXX.", ".XX....XX.", "....XX....", "...X..X...",
    ]),
    P("Tree", [
      "....XX....", "...XXXX...", "..XXXXXX..", ".XXXXXXXX.", "XXXXXXXXXX",
      "..XXXXXX..", "....XX....", "....XX....", "...XXXX...", "..XXXXXX..",
    ]),
    P("Flower", [
      "...XXXX...", "..X....X..", "..X.XX.X..", "...XXXX...", "....XX....",
      ".X..XX..X.", "..X.XX.X..", "....XX....", "....XX....", "...XXXX...",
    ]),
    P("Sailboat", [
      ".....X....", ".....XX...", ".....XXX..", ".....XXXX.", ".....X....",
      "..XXXXXXXX", ".XXXXXXXX.", "..XXXXXX..", "...XXXX...", "..........",
    ]),
    P("Cat", [
      "XX......XX", "XXX....XXX", "XXXXXXXXXX", "XX..XX..XX", "XXXXXXXXXX",
      "XXX.XX.XXX", ".XXXXXXXX.", "..XXXXXX..", "...XXXX...", "..........",
    ]),
    P("House", [
      "....XX....", "...XXXX...", "..XXXXXX..", ".XXXXXXXX.", "XXXXXXXXXX",
      ".X..XX..X.", ".X..XX..X.", ".X..XX..X.", ".XXXXXXXX.", "..........",
    ]),
    P("Fish", [
      "....XXXX..", "..XXXXXXXX", ".XX..XXXXX", "XXXXXXXXXX", ".XXXXXXXXX",
      "..XXXXXXXX", "....XXXX..", "...XX.....", "..XXXX....", "..........",
    ]),
    P("Umbrella", [
      "...XXXX...", ".XXXXXXXX.", "XXXXXXXXXX", "X.XX..XX.X", "....XX....",
      "....XX....", "....XX....", "....XX....", "...XX.....", "....XXX...",
    ]),
  ],
  15: [
    P("Castle", [
      "XX.XX.XX.XX.XX.", "XXXXXXXXXXXXXXX", "XX..XX...XX..XX",
      "XXXXXXXXXXXXXXX", "XXXXXXX.XXXXXXX", "XXXXXX...XXXXXX",
      "XXXXXX...XXXXXX", "XXXXXX...XXXXXX", "XXXXX.....XXXXX",
      "XXXXX.....XXXXX", "XXXXXXXXXXXXXXX", "X..X..X..X..X..",
      "XXXXXXXXXXXXXXX", ".XXXXXXXXXXXXX.", "..XXXXXXXXXXX..",
    ]),
    P("Owl", [
      "XX...........XX", "XXX.........XXX", ".XXXXXXXXXXXXX.",
      ".XX..XXXXX..XX.", ".XX.X.....X.XX.", ".XXXXXXXXXXXXX.",
      "..XXXXX.XXXXX..", "..XXXXXXXXXXX..", ".X.XXXXXXXXX.X.",
      ".X.XXXXXXXXX.X.", "..XXXXXXXXXXX..", "...XXXXXXXXX...",
      "....X.....X....", "...XX.....XX...", "...............",
    ]),
    P("Lighthouse", [
      "......XXX......", ".....XXXXX.....", ".....X...X.....",
      ".....XXXXX.....", "....XXXXXXX....", "....X.....X....",
      "...XXXXXXXXX...", "...X.......X...", "..XXXXXXXXXXX..",
      "..X.........X..", ".XXXXXXXXXXXXX.", ".X...........X.",
      "XXXXXXXXXXXXXXX", "..XXXXXXXXXXX..", ".XXXXXXXXXXXXX.",
    ]),
    P("Whale", [
      "...............", "......XXXX.....", "....XXXXXXXX...",
      "..XXXXXXXXXXXX.", ".XX..XXXXXXXXXX", "XXXXXXXXXXXXXXX",
      "XXXXXXXXXXXXXX.", ".XXXXXXXXXXXX..", "..XXXXXXXXXX...",
      "...XXXXXXXX....", "....XXXXXX..X..", ".....XXXX..XX..",
      "......XX...X...", "...............", ".X..X..X..X..X.",
    ]),
  ],
};

export function solutionGrid(picture) {
  return picture.rows.map((row) => [...row].map((ch) => ch === "X"));
}

export function cluesForLine(line) {
  const clues = [];
  let run = 0;
  for (const filled of line) {
    if (filled) run++;
    else if (run) { clues.push(run); run = 0; }
  }
  if (run) clues.push(run);
  return clues.length ? clues : [0];
}

export function computeClues(grid) {
  const size = grid.length;
  const rows = grid.map(cluesForLine);
  const cols = [];
  for (let c = 0; c < size; c++) cols.push(cluesForLine(grid.map((r) => r[c])));
  return { rows, cols };
}

// cells: 0 unknown, 1 filled, 2 marked. A line is complete when its filled
// runs already match the clues exactly.
export function lineComplete(cellsLine, clues) {
  const runs = cluesForLine(cellsLine.map((v) => v === 1));
  return runs.length === clues.length && runs.every((v, i) => v === clues[i]);
}

export function isSolved(cells, clues) {
  const size = cells.length;
  for (let r = 0; r < size; r++) if (!lineComplete(cells[r], clues.rows[r])) return false;
  for (let c = 0; c < size; c++) {
    if (!lineComplete(cells.map((row) => row[c]), clues.cols[c])) return false;
  }
  return true;
}

export function generatedPicture(size, seed) {
  const rand = mulberry32(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const grid = Array.from({ length: size }, () => Array(size).fill(false));
    const density = 0.42 + rand() * 0.14;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < Math.ceil(size / 2); c++) {
        const v = rand() < density;
        grid[r][c] = v;
        grid[r][size - 1 - c] = v; // mirror symmetry reads as a picture
      }
    }
    const rowOk = grid.every((row) => row.some(Boolean) && !row.every(Boolean));
    const colOk = grid[0].every((_, c) => {
      const col = grid.map((r) => r[c]);
      return col.some(Boolean) && !col.every(Boolean);
    });
    if (rowOk && colOk) {
      return { name: "Mystery picture", size, rows: grid.map((r) => r.map((v) => (v ? "X" : ".")).join("")) };
    }
  }
  return PICTURES[size][0];
}

export function puzzleFor(size, seed) {
  const rand = mulberry32(seed);
  // Mix curated pictures with generated ones for replay value.
  if (rand() < 0.55) {
    const list = PICTURES[size];
    return list[Math.floor(rand() * list.length)];
  }
  return generatedPicture(size, Math.floor(rand() * 1e9));
}

export const DAILY_SIZES = [15, 5, 10, 10, 5, 10, 15]; // Sun..Sat

export function dailyPuzzle(dateStr) {
  const day = new Date(dateStr + "T12:00:00").getDay();
  const size = DAILY_SIZES[day];
  const picture = puzzleFor(size, hashSeed("nonogram-daily-" + dateStr));
  return { size, picture, date: dateStr };
}

export function emptyCells(size) {
  return Array.from({ length: size }, () => Array(size).fill(0));
}
