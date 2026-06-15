/* 自分専用の勉強アプリ — フレームワーク不要のシンプルなクイズ SPA */

const STORAGE_KEY = "study-app-progress-v1";

const state = {
  set: null,          // 読み込んだ問題集
  progress: {},       // id -> { seen, correct, wrong, flagged }
  session: [],        // 今回出題する問題の配列
  index: 0,           // 現在の問題インデックス
  selected: new Set(),// 選択中の選択肢
  answered: false,    // 採点済みか
  sessionWrong: [],   // このセッションで間違えた問題
};

/* ---------- 永続化 ---------- */
function loadProgress() {
  try {
    state.progress = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    state.progress = {};
  }
}
function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}
function entry(id) {
  if (!state.progress[id]) {
    state.progress[id] = { seen: 0, correct: 0, wrong: 0, flagged: false };
  }
  return state.progress[id];
}

/* ---------- 画面遷移 ---------- */
function show(screenId) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(screenId).classList.add("active");
  window.scrollTo(0, 0);
}

/* ---------- 初期化 ---------- */
async function init() {
  loadProgress();
  try {
    const res = await fetch("data/questions.json");
    state.set = await res.json();
  } catch (e) {
    document.getElementById("set-desc").textContent =
      "問題データの読み込みに失敗しました。ローカルサーバー経由で開いてください（例: python3 -m http.server）。";
    return;
  }
  renderHome();
  bindEvents();
}

/* ---------- ホーム ---------- */
function renderHome() {
  const { title, description, questions } = state.set;
  document.getElementById("set-title").textContent = title || "勉強アプリ";
  document.getElementById("set-desc").textContent = description || "";

  // カテゴリ一覧
  const categories = [...new Set(questions.map((q) => q.category).filter(Boolean))];
  const sel = document.getElementById("category-select");
  sel.innerHTML = '<option value="__all__">すべて</option>' +
    categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");

  updateStats();
}

function updateStats() {
  const questions = state.set.questions;
  let correct = 0, total = 0, flagged = 0, wrong = 0;
  questions.forEach((q) => {
    const e = state.progress[q.id];
    if (e) {
      correct += e.correct;
      total += e.correct + e.wrong;
      if (e.flagged) flagged++;
      if (e.wrong > e.correct) wrong++;
    }
  });
  document.getElementById("stat-total").textContent = questions.length;
  document.getElementById("stat-accuracy").textContent =
    total ? Math.round((correct / total) * 100) + "%" : "-";
  document.getElementById("stat-flagged").textContent = flagged;
  document.getElementById("stat-wrong").textContent = wrong;
}

/* ---------- セッション開始 ---------- */
function startSession(filter) {
  const cat = document.getElementById("category-select").value;
  let pool = state.set.questions;

  if (cat !== "__all__") pool = pool.filter((q) => q.category === cat);
  if (filter === "wrong") {
    pool = pool.filter((q) => {
      const e = state.progress[q.id];
      return e && e.wrong > e.correct;
    });
  } else if (filter === "flagged") {
    pool = pool.filter((q) => state.progress[q.id]?.flagged);
  }

  if (pool.length === 0) {
    alert("該当する問題がありません。");
    return;
  }

  if (document.getElementById("shuffle-toggle").checked) {
    pool = shuffle([...pool]);
  } else {
    pool = [...pool];
  }

  state.session = pool;
  state.index = 0;
  state.sessionWrong = [];
  show("quiz");
  renderQuestion();
}

/* ---------- 問題表示 ---------- */
function renderQuestion() {
  const q = state.session[state.index];
  state.selected = new Set();
  state.answered = false;

  const isMulti = q.answer.length > 1;

  document.getElementById("q-category").textContent = q.category || "問題";
  document.getElementById("q-text").textContent = q.question;
  document.getElementById("q-hint").textContent = isMulti ? "（複数選択）" : "";

  // 進捗
  const progress = ((state.index) / state.session.length) * 100;
  document.getElementById("progress-fill").style.width = progress + "%";
  document.getElementById("progress-text").textContent =
    `${state.index + 1} / ${state.session.length}`;

  // フラグ
  const flagBtn = document.getElementById("flag-btn");
  flagBtn.classList.toggle("flagged", !!state.progress[q.id]?.flagged);

  // 選択肢
  const container = document.getElementById("choices");
  container.innerHTML = "";
  q.choices.forEach((text, i) => {
    const btn = document.createElement("button");
    btn.className = "choice" + (isMulti ? " multi" : "");
    btn.dataset.i = i;
    btn.innerHTML =
      `<span class="marker">${isMulti ? "" : String.fromCharCode(65 + i)}</span>` +
      `<span class="choice-text">${escapeHtml(text)}</span>`;
    btn.addEventListener("click", () => onChoice(i, isMulti));
    container.appendChild(btn);
  });

  // フッター・解説リセット
  document.getElementById("explanation").hidden = true;
  document.getElementById("submit-btn").hidden = false;
  document.getElementById("submit-btn").disabled = true;
  document.getElementById("next-btn").hidden = true;
}

function onChoice(i, isMulti) {
  if (state.answered) return;
  if (isMulti) {
    state.selected.has(i) ? state.selected.delete(i) : state.selected.add(i);
  } else {
    state.selected = new Set([i]);
  }
  // 表示更新
  document.querySelectorAll(".choice").forEach((el) => {
    el.classList.toggle("selected", state.selected.has(Number(el.dataset.i)));
  });
  document.getElementById("submit-btn").disabled = state.selected.size === 0;
}

/* ---------- 採点 ---------- */
function gradeQuestion() {
  if (state.selected.size === 0) return;
  const q = state.session[state.index];
  state.answered = true;

  const answer = new Set(q.answer);
  const isCorrect =
    answer.size === state.selected.size &&
    [...state.selected].every((i) => answer.has(i));

  // 選択肢の色付け
  document.querySelectorAll(".choice").forEach((el) => {
    const i = Number(el.dataset.i);
    el.classList.add("locked");
    if (answer.has(i)) el.classList.add("correct");
    else if (state.selected.has(i)) el.classList.add("wrong");
  });

  // 記録
  const e = entry(q.id);
  e.seen++;
  if (isCorrect) e.correct++;
  else { e.wrong++; state.sessionWrong.push(q); }
  saveProgress();

  // 解説
  const exp = document.getElementById("explanation");
  const label = document.getElementById("result-label");
  label.textContent = isCorrect ? "正解！" : "不正解";
  label.className = isCorrect ? "correct" : "wrong";
  document.getElementById("explanation-text").textContent = q.explanation || "";
  exp.hidden = false;

  document.getElementById("submit-btn").hidden = true;
  document.getElementById("next-btn").hidden = false;
}

function nextQuestion() {
  state.index++;
  if (state.index >= state.session.length) {
    finishSession();
  } else {
    renderQuestion();
  }
}

/* ---------- 結果 ---------- */
function finishSession() {
  const total = state.session.length;
  const wrong = state.sessionWrong.length;
  const correct = total - wrong;
  const pct = Math.round((correct / total) * 100);

  document.getElementById("result-score").textContent = pct + "%";
  document.getElementById("result-detail").textContent =
    `全 ${total} 問中 ${correct} 問正解（間違い ${wrong} 問）`;
  document.getElementById("retry-wrong").hidden = wrong === 0;

  updateStats();
  show("result");
}

/* ---------- イベント ---------- */
function bindEvents() {
  document.getElementById("start-all").addEventListener("click", () => startSession("all"));
  document.getElementById("start-wrong").addEventListener("click", () => startSession("wrong"));
  document.getElementById("start-flagged").addEventListener("click", () => startSession("flagged"));

  document.getElementById("submit-btn").addEventListener("click", gradeQuestion);
  document.getElementById("next-btn").addEventListener("click", nextQuestion);
  document.getElementById("quit-quiz").addEventListener("click", () => { updateStats(); show("home"); });
  document.getElementById("back-home").addEventListener("click", () => show("home"));

  document.getElementById("flag-btn").addEventListener("click", () => {
    const q = state.session[state.index];
    const e = entry(q.id);
    e.flagged = !e.flagged;
    saveProgress();
    document.getElementById("flag-btn").classList.toggle("flagged", e.flagged);
  });

  document.getElementById("retry-wrong").addEventListener("click", () => {
    state.session = shuffle([...state.sessionWrong]);
    state.index = 0;
    state.sessionWrong = [];
    show("quiz");
    renderQuestion();
  });

  document.getElementById("reset-progress").addEventListener("click", () => {
    if (confirm("学習記録（正答率・フラグ・要復習）をすべて消去します。よろしいですか？")) {
      state.progress = {};
      saveProgress();
      updateStats();
    }
  });
}

/* ---------- ユーティリティ ---------- */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

init();
