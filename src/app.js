import {
  PICTURES, computeClues, dailyPuzzle, emptyCells, hashSeed, isSolved,
  lineComplete, puzzleFor, solutionGrid,
} from "./engine.js";

const $ = (id) => document.getElementById(id);
const SAVE_KEY = "nonogram-save-v1";
const STATS_KEY = "nonogram-stats-v1";
const PREF_KEY = "nonogram-prefs-v1";

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

let prefs = { theme: "dark", sound: true, check: true };
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") }; } catch {}
let stats = { bySize: {}, daily: { streak: 0, bestStreak: 0, lastWin: null, wins: 0 } };
try { stats = { ...stats, ...JSON.parse(localStorage.getItem(STATS_KEY) || "{}") }; } catch {}

let game = null; // {mode,size,name,solution,clues,cells,mistakes,hints,seconds,startedAt,paused,won,date}
let paintMode = "fill";
let undoStack = [];
let timerId = null;
let drag = null; // {value, pointerId}

function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} }
function saveStats() { try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {} }
function saveGame() {
  try {
    if (!game || game.won) { localStorage.removeItem(SAVE_KEY); return; }
    const { solution, clues, ...rest } = game;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...rest, rows: game.rows, elapsed: game.seconds,
    }));
  } catch {}
}

// ---- sound (Web Audio, no assets) ----
let audioCtx = null;
function beep(freq, dur = 0.07, type = "sine", gain = 0.05) {
  if (!prefs.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
const sndFill = () => beep(520);
const sndMark = () => beep(340, 0.05, "triangle");
const sndErase = () => beep(240, 0.05, "triangle");
const sndError = () => beep(150, 0.16, "square", 0.04);
const sndWin = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.16), i * 110));

function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._id);
  toast._id = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---- game setup ----
function startGame(mode, picture, date = null) {
  const solution = solutionGrid(picture);
  game = {
    mode, size: picture.size, name: picture.name, rows: picture.rows,
    solution, clues: computeClues(solution), cells: emptyCells(picture.size),
    mistakes: 0, hints: 0, seconds: 0, paused: false, won: false, date,
  };
  undoStack = [];
  renderAll();
  saveGame();
}

function newGame(mode) {
  if (mode === "daily") {
    const d = dailyPuzzle(todayStr());
    startGame("daily", d.picture, d.date);
  } else {
    const size = Number(mode);
    startGame(mode, puzzleFor(size, hashSeed("nonogram-" + Date.now() + "-" + Math.random())));
  }
}

function restore() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (!raw || !raw.rows) return false;
    if (raw.mode === "daily" && raw.date !== todayStr()) return false; // stale daily
    const picture = { name: raw.name, size: raw.size, rows: raw.rows };
    startGame(raw.mode, picture, raw.date);
    game.cells = raw.cells;
    game.mistakes = raw.mistakes || 0;
    game.hints = raw.hints || 0;
    game.seconds = raw.elapsed || 0;
    renderAll();
    return true;
  } catch { return false; }
}

// ---- rendering ----
function renderAll() {
  document.querySelectorAll(".mode-tab").forEach((b) =>
    b.classList.toggle("active", b.dataset.mode === String(game.mode)));
  $("mode-label").textContent =
    game.mode === "daily" ? `Daily picture · ${game.size}×${game.size}` : `${game.size}×${game.size} picture`;
  const badge = $("streak-badge");
  badge.hidden = !(stats.daily.streak > 0);
  badge.textContent = stats.daily.streak > 0 ? `🔥 ${stats.daily.streak}` : "";
  $("hud-mistakes").textContent = game.mistakes;
  $("hud-hints").textContent = game.hints;
  $("hud-time").textContent = fmtTime(game.seconds);
  $("win-overlay").hidden = !game.won;
  $("pause-overlay").hidden = !game.paused;
  renderBoard();
}

function renderBoard() {
  const n = game.size;
  const puzzle = $("puzzle");
  puzzle.style.setProperty("--n", n);

  const colClues = $("col-clues");
  colClues.innerHTML = "";
  for (let c = 0; c < n; c++) {
    const d = document.createElement("div");
    d.className = "clue";
    d.dataset.col = c;
    d.innerHTML = game.clues.cols[c].map((v) => `<span>${v}</span>`).join("");
    colClues.appendChild(d);
  }
  const rowClues = $("row-clues");
  rowClues.innerHTML = "";
  for (let r = 0; r < n; r++) {
    const d = document.createElement("div");
    d.className = "clue";
    d.dataset.row = r;
    d.innerHTML = game.clues.rows[r].map((v) => `<span>${v}</span>`).join("");
    rowClues.appendChild(d);
  }

  const board = $("board");
  board.innerHTML = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = r; cell.dataset.c = c;
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Row ${r + 1} column ${c + 1}`);
      if ((c + 1) % 5 === 0 && c !== n - 1) cell.classList.add("bx");
      if ((r + 1) % 5 === 0 && r !== n - 1) cell.classList.add("by");
      board.appendChild(cell);
    }
  }
  paintCells();
}

function cellEl(r, c) {
  return $("board").children[r * game.size + c];
}

function paintCells() {
  const n = game.size;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const el = cellEl(r, c), v = game.cells[r][c];
      el.classList.toggle("filled", v === 1);
      el.classList.toggle("marked", v === 2);
      el.textContent = v === 2 ? "✕" : "";
    }
  }
  // dim clues whose line already matches
  document.querySelectorAll("#row-clues .clue").forEach((d, r) =>
    d.classList.toggle("done", lineComplete(game.cells[r], game.clues.rows[r])));
  document.querySelectorAll("#col-clues .clue").forEach((d, c) =>
    d.classList.toggle("done", lineComplete(game.cells.map((row) => row[c]), game.clues.cols[c])));
}

function highlight(r, c) {
  document.querySelectorAll(".cell.hl").forEach((el) => el.classList.remove("hl"));
  document.querySelectorAll(".clue.hl").forEach((el) => el.classList.remove("hl"));
  if (r == null) return;
  for (let i = 0; i < game.size; i++) {
    cellEl(r, i).classList.add("hl");
    cellEl(i, c).classList.add("hl");
  }
  document.querySelector(`#row-clues .clue[data-row="${r}"]`)?.classList.add("hl");
  document.querySelector(`#col-clues .clue[data-col="${c}"]`)?.classList.add("hl");
}

// ---- painting (unified Pointer Events: mouse/trackpad/touch/pen) ----
function applyCell(r, c, value, record = true) {
  if (game.won || game.paused) return false;
  const prev = game.cells[r][c];
  if (prev === value) return false;
  if (value === 1 && prefs.check && !game.solution[r][c]) {
    game.mistakes++;
    $("hud-mistakes").textContent = game.mistakes;
    const el = cellEl(r, c);
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
    sndError();
    saveGame();
    return false;
  }
  if (record) undoStack.push({ r, c, prev });
  game.cells[r][c] = value;
  paintCells();
  if (value === 1) sndFill(); else if (value === 2) sndMark(); else sndErase();
  saveGame();
  checkWin();
  return true;
}

function boardCellFromEvent(e) {
  const board = $("board");
  const rect = board.getBoundingClientRect();
  const c = Math.floor(((e.clientX - rect.left) / rect.width) * game.size);
  const r = Math.floor(((e.clientY - rect.top) / rect.height) * game.size);
  if (r < 0 || c < 0 || r >= game.size || c >= game.size) return null;
  return { r, c };
}

function onPointerDown(e) {
  if (game.won || game.paused) return;
  const pos = boardCellFromEvent(e);
  if (!pos) return;
  e.preventDefault();
  $("board").setPointerCapture?.(e.pointerId);
  const wantMark = paintMode === "mark" || e.button === 2;
  const target = wantMark ? 2 : 1;
  const current = game.cells[pos.r][pos.c];
  // Dragging from an already-painted cell erases; otherwise paints target.
  drag = { value: current === target ? 0 : target, pointerId: e.pointerId };
  applyCell(pos.r, pos.c, drag.value);
  highlight(pos.r, pos.c);
}

function onPointerMove(e) {
  const pos = boardCellFromEvent(e);
  if (pos) highlight(pos.r, pos.c);
  if (!drag || e.pointerId !== drag.pointerId || !pos) return;
  applyCell(pos.r, pos.c, drag.value);
}

function onPointerUp(e) {
  if (drag && e.pointerId === drag.pointerId) drag = null;
}

function checkWin() {
  if (game.won || !isSolved(game.cells, game.clues)) return;
  game.won = true;
  // tidy: mark every remaining unknown as ✕ so the picture reads clean
  for (let r = 0; r < game.size; r++)
    for (let c = 0; c < game.size; c++)
      if (game.cells[r][c] === 0) game.cells[r][c] = 2;
  paintCells();
  sndWin();
  recordWin();
  $("win-title").textContent = `It's a ${game.name.toLowerCase()}!`;
  $("win-sub").textContent =
    `${fmtTime(game.seconds)} · ${game.mistakes} mistakes · ${game.hints} hints` +
    (game.mode === "daily" ? ` · streak ${stats.daily.streak}` : "");
  $("win-overlay").hidden = false;
  saveGame();
}

function recordWin() {
  const key = String(game.size);
  const s = stats.bySize[key] || { played: 0, won: 0, bestTime: null };
  s.played++; s.won++;
  if (s.bestTime == null || game.seconds < s.bestTime) s.bestTime = game.seconds;
  stats.bySize[key] = s;
  if (game.mode === "daily") {
    const today = todayStr();
    if (stats.daily.lastWin !== today) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
      stats.daily.streak = stats.daily.lastWin === yStr ? stats.daily.streak + 1 : 1;
      stats.daily.bestStreak = Math.max(stats.daily.bestStreak, stats.daily.streak);
      stats.daily.lastWin = today;
      stats.daily.wins++;
    }
  }
  saveStats();
  const badge = $("streak-badge");
  badge.hidden = !(stats.daily.streak > 0);
  badge.textContent = stats.daily.streak > 0 ? `🔥 ${stats.daily.streak}` : "";
}

// ---- controls ----
function setPaintMode(mode) {
  paintMode = mode;
  $("mode-fill").classList.toggle("active", mode === "fill");
  $("mode-mark").classList.toggle("active", mode === "mark");
  $("mode-fill").setAttribute("aria-pressed", mode === "fill");
  $("mode-mark").setAttribute("aria-pressed", mode === "mark");
}

function hint() {
  if (game.won || game.paused) return;
  const wrong = [], missing = [];
  for (let r = 0; r < game.size; r++) for (let c = 0; c < game.size; c++) {
    if (game.cells[r][c] === 1 && !game.solution[r][c]) wrong.push([r, c]);
    if (game.solution[r][c] && game.cells[r][c] !== 1) missing.push([r, c]);
  }
  const pool = wrong.length ? wrong : missing;
  if (!pool.length) { toast("Nothing left to hint."); return; }
  const [r, c] = pool[Math.floor(Math.random() * pool.length)];
  game.hints++;
  $("hud-hints").textContent = game.hints;
  const wasCheck = prefs.check; prefs.check = false;
  applyCell(r, c, wrong.length ? 2 : 1);
  prefs.check = wasCheck;
  const el = cellEl(r, c);
  el.classList.remove("reveal"); void el.offsetWidth; el.classList.add("reveal");
  highlight(r, c);
  saveGame();
}

function renderStats() {
  const rows = [5, 10, 15].map((size) => {
    const s = stats.bySize[String(size)] || { played: 0, won: 0, bestTime: null };
    return `<tr><td>${size}×${size}</td><td>${s.won}</td><td>${s.bestTime == null ? "—" : fmtTime(s.bestTime)}</td></tr>`;
  }).join("");
  $("stats-body").innerHTML = `
    <table class="stats-table">
      <tr><th>Size</th><th>Solved</th><th>Best time</th></tr>${rows}
    </table>
    <p>Daily streak: <strong>${stats.daily.streak}</strong> · best streak <strong>${stats.daily.bestStreak}</strong> · daily wins <strong>${stats.daily.wins}</strong></p>`;
}

function applyPrefs() {
  document.documentElement.dataset.theme = prefs.theme;
  $("sound-btn").classList.toggle("off", !prefs.sound);
  $("check-toggle").checked = prefs.check;
}

// ---- wiring ----
function init() {
  applyPrefs();
  const board = $("board");
  board.addEventListener("pointerdown", onPointerDown);
  board.addEventListener("pointermove", onPointerMove);
  board.addEventListener("pointerup", onPointerUp);
  board.addEventListener("pointercancel", onPointerUp);
  board.addEventListener("pointerleave", () => highlight(null));
  board.addEventListener("contextmenu", (e) => e.preventDefault());

  document.querySelectorAll(".mode-tab").forEach((b) =>
    b.addEventListener("click", () => newGame(b.dataset.mode)));
  $("new-btn").addEventListener("click", () => newGame(game.mode));
  $("again-btn").addEventListener("click", () => newGame(game.mode === "daily" ? "10" : game.mode));
  $("pause-btn").addEventListener("click", () => {
    if (game.won) return;
    game.paused = true; renderAll();
  });
  $("resume-btn").addEventListener("click", () => { game.paused = false; renderAll(); });
  $("mode-fill").addEventListener("click", () => setPaintMode("fill"));
  $("mode-mark").addEventListener("click", () => setPaintMode("mark"));
  $("check-toggle").addEventListener("change", (e) => {
    prefs.check = e.target.checked; savePrefs();
    toast(prefs.check ? "Mistakes will be flagged." : "Mistake checking off — trust the clues.");
  });
  $("undo-btn").addEventListener("click", () => {
    const last = undoStack.pop();
    if (!last || game.won) return;
    game.cells[last.r][last.c] = last.prev;
    paintCells(); sndErase(); saveGame();
  });
  $("hint-btn").addEventListener("click", hint);
  $("clear-btn").addEventListener("click", () => {
    if (game.won) return;
    for (let r = 0; r < game.size; r++) for (let c = 0; c < game.size; c++) {
      if (game.cells[r][c] !== 0) { undoStack.push({ r, c, prev: game.cells[r][c] }); game.cells[r][c] = 0; }
    }
    paintCells(); saveGame();
  });
  $("share-btn").addEventListener("click", async () => {
    const text = `Nonogram ${game.mode === "daily" ? "daily " : ""}${game.size}×${game.size} — ${game.name} in ${fmtTime(game.seconds)}, ${game.mistakes} mistakes, ${game.hints} hints. https://718labs.github.io/nonogram/`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast("Result copied."); }
    } catch {}
  });
  $("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
  $("stats-btn").addEventListener("click", () => { renderStats(); $("stats-dialog").showModal(); });
  $("theme-btn").addEventListener("click", () => {
    prefs.theme = prefs.theme === "dark" ? "light" : "dark";
    applyPrefs(); savePrefs();
  });
  $("sound-btn").addEventListener("click", () => {
    prefs.sound = !prefs.sound; applyPrefs(); savePrefs();
    if (prefs.sound) sndFill();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "f" || e.key === "F") setPaintMode("fill");
    if (e.key === "x" || e.key === "X") setPaintMode("mark");
    if ((e.ctrlKey || e.metaKey) && e.key === "z") $("undo-btn").click();
  });

  if (!restore()) newGame("daily");
  timerId = setInterval(() => {
    if (game && !game.paused && !game.won && !document.hidden) {
      game.seconds++;
      $("hud-time").textContent = fmtTime(game.seconds);
      if (game.seconds % 10 === 0) saveGame();
    }
  }, 1000);
}

init();
export { PICTURES };
