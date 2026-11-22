// 背单词：间隔复习（从服务器 vocab.py 移植，简化）
// 结果三档：again 不会；hard 会但吃力；good 会。级数 0..8，对应间隔天数 INTERVALS，到第 5 级算掌握
const INTERVALS = [0, 1, 2, 4, 7, 15, 30, 60, 120];
const MASTERED_STEP = 5;
const DAY = 86400000;
const SPELL_FROM = { primary: 3, zk: 2, gk: 2 };

let data = null;
let byId = null;

function load() {
  if (data) return Promise.resolve(data);
  const path = '../pkg_vocab/data.js';
  const p = typeof require.async === 'function' ? require.async(path) : Promise.resolve(require(path));
  return p.then(function (d) {
    data = d;
    byId = {};
    d.words.forEach(function (row) {
      byId[row[0]] = { id: row[0], word: row[0], phonetic: row[1], senses: row[2], forms: row[3], books: row[4], rank: row[5] };
    });
    return d;
  });
}

function dayStart(ts) {
  const d = new Date(ts || Date.now());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function gloss(w) {
  return (w.senses || []).slice(0, 2).map(function (s) { return s[1]; }).join('；');
}
function pos(w) { return (w.senses && w.senses[0] && w.senses[0][0]) || ''; }

function bookWords(bookId) {
  return data.words.filter(function (row) { return row[4].indexOf(bookId) >= 0; })
    .sort(function (a, b) { return a[5] - b[5]; }).map(function (row) { return row[0]; });
}

function applyResult(st, wordId, result, now) {
  now = now || Date.now();
  st = st || { w: wordId, step: 0, due: 0, reps: 0, wrong: 0, first: now, last: 0 };
  const today = dayStart(now);
  if (result === 'again') {
    st.step = 0;
    st.wrong += 1;
    st.due = today + DAY;
  } else {
    st.step = result === 'good' ? Math.min(st.step + 1, INTERVALS.length - 1) : Math.max(st.step, 1);
    st.due = today + INTERVALS[st.step] * DAY;
  }
  st.reps += 1;
  st.last = now;
  return st;
}

function shuffle(arr, seed) {
  let x = seed || 1;
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const j = x % (i + 1);
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function choices(w, bookId, seed) {
  const g = gloss(w);
  const pool = shuffle(bookWords(bookId).slice(0, 1500), seed).map(function (id) { return byId[id]; });
  const picks = [];
  for (let i = 0; i < pool.length && picks.length < 3; i++) {
    const c = pool[i];
    const cg = gloss(c);
    if (c.id !== w.id && cg && cg !== g && picks.indexOf(cg) < 0 && pos(c) === pos(w)) picks.push(cg);
  }
  for (let i = 0; i < pool.length && picks.length < 3; i++) {
    const cg = gloss(pool[i]);
    if (pool[i].id !== w.id && cg && cg !== g && picks.indexOf(cg) < 0) picks.push(cg);
  }
  return shuffle(picks.concat([g]), seed + 7);
}

// 今天的任务：先复习到期的词，再学新词
function session(states, bookId, dailyNew, now) {
  now = now || Date.now();
  const today = dayStart(now);
  const seed = Math.floor(now / 1000) % 100000;
  const due = Object.keys(states).map(function (k) { return states[k]; })
    .filter(function (s) { return byId[s.w] && s.due < today + DAY && s.last < today; })
    .sort(function (a, b) { return (a.due - b.due) || (a.step - b.step); }).slice(0, 60);
  const newToday = Object.keys(states).filter(function (k) { return states[k].first >= today; }).length;
  const left = Math.max(0, dailyNew - newToday);
  const fresh = bookWords(bookId).filter(function (id) { return !states[id]; }).slice(0, left);
  const items = [];
  due.forEach(function (s, i) {
    const w = byId[s.w];
    const spell = s.step >= (SPELL_FROM[bookId] || 2);
    items.push({ word: w, gloss: gloss(w), kind: 'review', tasks: spell ? ['spell'] : ['choice'],
      choices: spell ? [] : choices(w, bookId, seed + i) });
  });
  fresh.forEach(function (id, i) {
    const w = byId[id];
    items.push({ word: w, gloss: gloss(w), kind: 'new', tasks: ['card', 'choice'], choices: choices(w, bookId, seed + 100 + i) });
  });
  return { items: items, reviewCount: due.length, newCount: fresh.length };
}

function overview(states, bookId, now) {
  now = now || Date.now();
  const today = dayStart(now);
  const list = Object.keys(states).map(function (k) { return states[k]; });
  const ids = bookWords(bookId);
  const inBook = {};
  ids.forEach(function (id) { inBook[id] = true; });
  return {
    total: ids.length,
    learned: list.filter(function (s) { return inBook[s.w]; }).length,
    mastered: list.filter(function (s) { return inBook[s.w] && s.step >= MASTERED_STEP; }).length,
    due: list.filter(function (s) { return s.due < today + DAY && s.last < today; }).length,
    newToday: list.filter(function (s) { return s.first >= today; }).length
  };
}

function books() { return data ? data.books : []; }
function license() { return data ? data.license : ''; }

module.exports = { load: load, session: session, overview: overview, applyResult: applyResult, books: books,
  license: license, gloss: gloss, dayStart: dayStart, MASTERED_STEP: MASTERED_STEP };
