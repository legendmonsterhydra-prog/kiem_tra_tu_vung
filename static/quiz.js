"use strict";

/* ---------- Hàm thuần: tách nghĩa, chuẩn hóa, chấm điểm ---------- */
const SEPARATORS = /[,;/|]/;

function stripDiacritics(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

function normalize(s, ignoreAccents) {
  let t = String(s).normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
  if (ignoreAccents) t = stripDiacritics(t);
  return t;
}

function splitMeanings(raw) {
  return String(raw).split(SEPARATORS).map((p) => p.trim()).filter(Boolean);
}

function isCorrect(answer, meaning, ignoreAccents) {
  const a = normalize(answer, ignoreAccents);
  if (!a) return false;
  const candidates = new Set(splitMeanings(meaning).map((m) => normalize(m, ignoreAccents)));
  candidates.add(normalize(meaning, ignoreAccents));
  if (candidates.has(a)) return true;
  // Người dùng gõ nhiều nghĩa cùng lúc: chỉ cần một nghĩa khớp
  const parts = splitMeanings(answer).map((p) => normalize(p, ignoreAccents));
  return parts.length > 1 && parts.some((p) => candidates.has(p));
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatTime(totalSeconds) {
  const t = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(t / 60)).padStart(2, "0");
  const sec = String(t % 60).padStart(2, "0");
  return `${m}:${sec}`;
}

/* ---------- Giao diện ---------- */
function initApp() {
  const $ = (id) => document.getElementById(id);
  const el = {
    setup: $("setup"), quiz: $("quiz"), summary: $("summary"),
    fileInput: $("fileInput"), fileName: $("fileName"), dropzone: $("dropzone"),
    startBtn: $("startBtn"), uploadError: $("uploadError"), changeFileBtn: $("changeFileBtn"),
    progressText: $("progressText"), scoreText: $("scoreText"), barFill: $("barFill"),
    card: $("card"), wordText: $("wordText"), meaningBox: $("meaningBox"),
    form: $("answerForm"), input: $("answerInput"), feedback: $("feedback"),
    checkBtn: $("checkBtn"), revealBtn: $("revealBtn"), manualBtn: $("manualBtn"), nextBtn: $("nextBtn"),
    accentToggle: $("accentToggle"),
    modeSelect: $("modeSelect"), countSelect: $("countSelect"),
    timeText: $("timeText"), summaryTime: $("summaryTime"),
    cardLabel: $("cardLabel"), answerLabel: $("answerLabel"), themeBtn: $("themeBtn"),
    summaryScore: $("summaryScore"), summaryNote: $("summaryNote"),
    wrongWrap: $("wrongWrap"), wrongList: $("wrongList"),
    reviewBtn: $("reviewBtn"), restartBtn: $("restartBtn"),
  };

  const state = {
    all: [], queue: [], idx: 0, score: 0, wrong: [], missed: false, done: false,
    mode: "forward", startTime: 0, timerId: null, elapsed: 0,
  };

  /* --- Chế độ xuôi/ngược: đề bài và đáp án --- */
  const isReverse = () => state.mode === "reverse";
  const promptOf = (item) => (isReverse() ? item.meaning : item.word);
  const answerOf = (item) => (isReverse() ? item.word : item.meaning);

  /* --- Đồng hồ --- */
  function stopTimer() {
    if (state.timerId !== null) { clearInterval(state.timerId); state.timerId = null; }
  }
  function currentElapsed() {
    return (Date.now() - state.startTime) / 1000;
  }
  function startTimer() {
    stopTimer();
    state.startTime = Date.now();
    el.timeText.textContent = formatTime(0);
    state.timerId = setInterval(() => {
      el.timeText.textContent = formatTime(currentElapsed());
    }, 1000);
  }

  /* --- Giao diện sáng/tối --- */
  const root = document.documentElement;
  function currentTheme() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function updateThemeBtn() {
    el.themeBtn.textContent = currentTheme() === "dark" ? "Chế độ sáng" : "Chế độ tối";
  }
  el.themeBtn.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (_) { /* bỏ qua */ }
    updateThemeBtn();
  });
  updateThemeBtn();

  function show(view) {
    if (view !== "quiz") stopTimer();
    el.setup.hidden = view !== "setup";
    el.quiz.hidden = view !== "quiz";
    el.summary.hidden = view !== "summary";
    el.changeFileBtn.hidden = view === "setup" || !state.all.length;
  }

  function setFeedback(text, kind) {
    el.feedback.textContent = text;
    el.feedback.className = "feedback" + (kind ? " " + kind : "");
  }

  function markWrong(item) {
    if (!state.wrong.includes(item)) state.wrong.push(item);
  }

  /* --- Nạp file --- */
  function setFile(file) {
    if (!file) return;
    el.fileName.textContent = file.name;
    el.dropzone.classList.add("has-file");
    el.startBtn.disabled = false;
    el.uploadError.hidden = true;
  }

  el.fileInput.addEventListener("change", () => setFile(el.fileInput.files[0]));

  ["dragenter", "dragover"].forEach((ev) =>
    el.dropzone.addEventListener(ev, (e) => { e.preventDefault(); el.dropzone.classList.add("drag"); }));
  ["dragleave", "drop"].forEach((ev) =>
    el.dropzone.addEventListener(ev, (e) => { e.preventDefault(); el.dropzone.classList.remove("drag"); }));
  el.dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer && e.dataTransfer.files[0];
    if (!file) return;
    try { el.fileInput.files = e.dataTransfer.files; } catch (_) { /* bỏ qua */ }
    setFile(file);
  });

  el.startBtn.addEventListener("click", async () => {
    const file = el.fileInput.files[0];
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    el.startBtn.disabled = true;
    el.startBtn.textContent = "Đang đọc file...";
    el.uploadError.hidden = true;
    try {
      const res = await fetch("/api/upload", { method: "POST", body });
      let data = null;
      try { data = await res.json(); } catch (_) { /* không phải JSON */ }
      if (!res.ok || !data || !data.ok) {
        throw new Error((data && data.error) || "Không tải được file. Hãy thử lại.");
      }
      state.all = data.items;
      startRound(pickRound(state.all));
    } catch (err) {
      el.uploadError.textContent = err.message || "Không kết nối được tới server.";
      el.uploadError.hidden = false;
    } finally {
      el.startBtn.disabled = false;
      el.startBtn.textContent = "Bắt đầu học";
    }
  });

  el.changeFileBtn.addEventListener("click", () => show("setup"));

  /* --- Lượt học --- */
  function pickRound(list) {
    const n = parseInt(el.countSelect.value, 10); // "all" -> NaN -> lấy hết
    return Number.isFinite(n) ? list.slice(0, n) : list.slice();
  }

  function startRound(items) {
    state.mode = el.modeSelect.value;
    state.queue = items.slice();
    state.idx = 0;
    state.score = 0;
    state.wrong = [];
    show("quiz");
    startTimer();
    renderCard();
  }

  function renderCard() {
    const item = state.queue[state.idx];
    state.missed = false;
    state.done = false;

    const prompt = promptOf(item);
    el.wordText.textContent = prompt;
    el.wordText.lang = isReverse() ? "vi" : "en";
    el.wordText.classList.toggle("long", prompt.length > 24);
    el.cardLabel.textContent = isReverse() ? "Từ tiếng Anh có nghĩa này" : "Nghĩa tiếng Việt của từ";
    el.answerLabel.textContent = isReverse() ? "Từ tiếng Anh" : "Nghĩa tiếng Việt";
    el.input.placeholder = isReverse() ? "Gõ từ tiếng Anh rồi nhấn Enter" : "Gõ nghĩa tiếng Việt rồi nhấn Enter";
    el.input.lang = isReverse() ? "en" : "vi";
    el.meaningBox.hidden = true;
    el.meaningBox.textContent = "";
    el.card.className = "card";

    el.input.value = "";
    el.input.readOnly = false;
    setFeedback("");

    el.checkBtn.hidden = false;
    el.revealBtn.hidden = false;
    el.manualBtn.hidden = true;
    el.nextBtn.hidden = true;

    el.progressText.textContent = `Từ ${state.idx + 1} / ${state.queue.length}`;
    el.scoreText.textContent = `Đúng ${state.score}`;
    el.barFill.style.width = `${(state.idx / state.queue.length) * 100}%`;
    el.input.focus();
  }

  function finishCard(kind, message) {
    const item = state.queue[state.idx];
    state.done = true;
    el.input.readOnly = true;
    el.meaningBox.textContent = answerOf(item);
    el.meaningBox.lang = isReverse() ? "en" : "vi";
    el.meaningBox.hidden = false;
    el.card.className = "card " + kind;
    setFeedback(message, kind === "ok" ? "ok" : "info");
    el.checkBtn.hidden = true;
    el.revealBtn.hidden = true;
    el.manualBtn.hidden = true;
    el.nextBtn.hidden = false;
    el.scoreText.textContent = `Đúng ${state.score}`;
    el.input.focus(); // giữ focus ở ô nhập để Enter chuyển từ
  }

  function next() {
    state.idx += 1;
    if (state.idx >= state.queue.length) showSummary();
    else renderCard();
  }

  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.done) { next(); return; }

    const item = state.queue[state.idx];
    const answer = el.input.value;
    if (!normalize(answer)) {
      setFeedback(isReverse() ? "Hãy nhập từ trước khi kiểm tra." : "Hãy nhập nghĩa trước khi kiểm tra.", "info");
      el.input.focus();
      return;
    }

    if (isCorrect(answer, answerOf(item), el.accentToggle.checked)) {
      if (!state.missed) state.score += 1;
      finishCard("ok", state.missed ? "Đúng rồi! Từ này sẽ nằm trong danh sách ôn lại." : "Chính xác!");
    } else {
      state.missed = true;
      markWrong(item);
      el.manualBtn.hidden = false;
      setFeedback(isReverse()
          ? "Chưa khớp. Gõ lại, bấm Xem đáp án, hoặc Tính là đúng nếu bạn viết đúng nghĩa khác."
          : "Chưa khớp. Gõ lại, bấm Xem đáp án, hoặc Tính là đúng nếu bạn viết đồng nghĩa.", "bad");
      el.card.classList.remove("shake");
      void el.card.offsetWidth; // chạy lại hiệu ứng
      el.card.classList.add("shake");
      el.input.select();
    }
  });

  el.revealBtn.addEventListener("click", () => {
    markWrong(state.queue[state.idx]);
    finishCard("bad", isReverse() ? "Từ này là:" : "Nghĩa của từ này:");
  });

  el.manualBtn.addEventListener("click", () => {
    const item = state.queue[state.idx];
    state.wrong = state.wrong.filter((w) => w !== item);
    state.score += 1;
    finishCard("ok", "Đã tính là đúng.");
  });

  el.nextBtn.addEventListener("click", next);

  /* --- Tổng kết --- */
  function showSummary() {
    const total = state.queue.length;
    state.elapsed = currentElapsed();
    el.barFill.style.width = "100%";
    el.summaryScore.textContent = `Đúng ${state.score} / ${total} từ`;
    el.summaryNote.textContent = state.wrong.length
      ? `Có ${state.wrong.length} từ cần ôn lại.`
      : "Bạn trả lời đúng tất cả, rất tốt!";

    const avg = (state.elapsed / total).toFixed(1).replace(".", ",");
    el.summaryTime.textContent = `Thời gian: ${formatTime(state.elapsed)} (trung bình ${avg} giây/từ)`;

    el.wrongList.replaceChildren();
    state.wrong.forEach((it) => {
      const li = document.createElement("li");
      const w = document.createElement("span");
      const m = document.createElement("span");
      w.className = "w"; w.textContent = it.word;
      m.className = "m"; m.textContent = it.meaning;
      li.append(w, m);
      el.wrongList.append(li);
    });

    el.wrongWrap.hidden = !state.wrong.length;
    el.reviewBtn.hidden = !state.wrong.length;
    show("summary");
  }

  el.reviewBtn.addEventListener("click", () => startRound(shuffle(state.wrong)));
  el.restartBtn.addEventListener("click", () => startRound(pickRound(shuffle(state.all))));

  show("setup");
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initApp);
}
if (typeof module !== "undefined") {
  module.exports = { normalize, splitMeanings, isCorrect, shuffle, formatTime, initApp };
}
