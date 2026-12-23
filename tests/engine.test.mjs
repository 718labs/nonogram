import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PICTURES, cluesForLine, computeClues, dailyPuzzle, emptyCells,
  generatedPicture, hashSeed, isSolved, lineComplete, puzzleFor, solutionGrid,
} from "../src/engine.js";

test("clue generation for runs", () => {
  assert.deepEqual(cluesForLine([true, true, false, true]), [2, 1]);
  assert.deepEqual(cluesForLine([false, false, false]), [0]);
  assert.deepEqual(cluesForLine([true, true, true]), [3]);
  assert.deepEqual(cluesForLine([false, true, false, true, true, false]), [1, 2]);
});

test("curated pictures are square and well-formed", () => {
  for (const [size, list] of Object.entries(PICTURES)) {
    assert.ok(list.length >= 3, `${size} has pictures`);
    for (const p of list) {
      assert.equal(p.rows.length, Number(size), p.name);
      for (const row of p.rows) {
        assert.equal(row.length, Number(size), `${p.name}: ${row}`);
        assert.match(row, /^[X.]+$/);
      }
    }
  }
});

test("solution grid satisfies its own clues (win check)", () => {
  for (const list of Object.values(PICTURES)) {
    for (const p of list) {
      const grid = solutionGrid(p);
      const clues = computeClues(grid);
      const cells = grid.map((row) => row.map((v) => (v ? 1 : 2)));
      assert.equal(isSolved(cells, clues), true, p.name);
      assert.equal(isSolved(emptyCells(p.size), clues), false, p.name);
    }
  }
});

test("one wrong fill breaks the win", () => {
  const p = PICTURES[5][0];
  const grid = solutionGrid(p);
  const clues = computeClues(grid);
  const cells = grid.map((row) => row.map((v) => (v ? 1 : 2)));
  cells[0][0] = 1; // heart corner is empty in the solution
  assert.equal(isSolved(cells, clues), false);
});

test("lineComplete dims only exact matches", () => {
  assert.equal(lineComplete([1, 1, 0, 1, 0], [2, 1]), true);
  assert.equal(lineComplete([1, 1, 1, 0, 0], [2, 1]), false);
  assert.equal(lineComplete([2, 2, 2], [0]), true);
  assert.equal(lineComplete([0, 0, 0], [0]), true);
});

test("generated pictures are square, mirrored, no empty/full lines", () => {
  for (const size of [5, 10, 15]) {
    for (let seed = 1; seed <= 20; seed++) {
      const p = generatedPicture(size, seed * 7919);
      assert.equal(p.rows.length, size);
      for (const row of p.rows) {
        assert.equal(row.length, size);
        assert.equal(row, [...row].reverse().join(""), "mirror symmetry");
        assert.ok(row.includes("X") && row.includes("."));
      }
      const grid = solutionGrid(p);
      const clues = computeClues(grid);
      const cells = grid.map((r) => r.map((v) => (v ? 1 : 2)));
      assert.equal(isSolved(cells, clues), true);
    }
  }
});

test("daily puzzle is deterministic and size rotates by weekday", () => {
  const a = dailyPuzzle("2026-12-23"); // Wednesday
  const b = dailyPuzzle("2026-12-23");
  assert.deepEqual(a, b);
  assert.equal(a.size, 10);
  assert.equal(dailyPuzzle("2026-12-21").size, 5); // Monday
  assert.equal(dailyPuzzle("2026-12-27").size, 15); // Sunday
  const other = dailyPuzzle("2026-12-24");
  assert.notDeepEqual(
    { size: a.size, rows: a.picture.rows },
    { size: other.size, rows: other.picture.rows },
  );
});

test("puzzleFor is deterministic per seed", () => {
  assert.deepEqual(puzzleFor(10, hashSeed("x")), puzzleFor(10, hashSeed("x")));
});
