// 掌握度（贝叶斯知识追踪）、间隔复习、每日计划（从服务器 mastery.py 移植）
const content = require('./content.js');

const SLIP = 0.1, LEARN = 0.12, MASTERED = 0.95;
const REVIEW_DAYS = [1, 3, 7, 16, 35];
const DAY = 86400000;

function guessRate(q) {
  if (q.type === 'choice' && q.choices.length) return Math.min(0.5, 1 / q.choices.length);
  if (q.type === 'self') return 0.3;
  return 0.05;
}

function bktUpdate(p, correct, guess) {
  p = Math.min(Math.max(p, 0.001), 0.999);
  const post = correct
    ? p * (1 - SLIP) / (p * (1 - SLIP) + (1 - p) * guess)
    : p * SLIP / (p * SLIP + (1 - p) * (1 - guess));
  return Math.min(0.999, post + (1 - post) * LEARN);
}

function stars(p) {
  if (p >= MASTERED) return 3;
  if (p >= 0.8) return 2;
  if (p >= 0.55) return 1;
  return 0;
}

function newState() { return { p: 0.3, n: 0, c: 0, last: 0, step: -1, next: 0 }; }

// 记一次作答；context 为 'review' 时按复习处理
function record(state, q, correct, context, now) {
  now = now || Date.now();
  const s = state || newState();
  s.n += 1;
  s.c += correct ? 1 : 0;
  const before = s.p;
  s.p = bktUpdate(s.p, correct, guessRate(q));
  s.last = now;
  if (context === 'review' || s.step >= 0) {
    if (correct && s.p >= MASTERED) {
      s.step = Math.min(s.step + 1, REVIEW_DAYS.length - 1);
      s.next = now + REVIEW_DAYS[s.step] * DAY;
    } else if (!correct) {
      s.step = 0;
      s.p = Math.min(s.p, 0.7);
      s.next = now + DAY;
    }
  } else if (s.p >= MASTERED && before < MASTERED) {
    s.step = 0;
    s.next = now + REVIEW_DAYS[0] * DAY;
  }
  return s;
}

// 摸底结论换算成掌握度初值：只采用测过的点和推断很确定的点
function fromDiagnosis(beliefs, tested) {
  const out = {};
  Object.keys(beliefs).forEach(function (tid) {
    const p = beliefs[tid];
    if (tested[tid]) out[tid] = { mastered: 0.9, shaky: 0.55, weak: 0.1 }[tested[tid]] || p;
    else if (p >= 0.85) out[tid] = 0.85;
    else if (p <= 0.28) out[tid] = 0.15;
  });
  return out;
}

function pickPractice(tid, p, recent, rnd) {
  const pool = content.byTopic[tid] || [];
  if (!pool.length) return null;
  const want = p < 0.45 ? 1 : (p < 0.85 ? 2 : 3);
  let fresh = pool.filter(function (q) { return recent.indexOf(q.id) < 0; });
  if (!fresh.length) fresh = pool;
  fresh = fresh.slice().sort(function (a, b) {
    return (Math.abs(a.level - want) - Math.abs(b.level - want)) || (a.id < b.id ? -1 : 1);
  });
  const d0 = Math.abs(fresh[0].level - want);
  const best = fresh.filter(function (q) { return Math.abs(q.level - want) === d0; });
  return best[Math.abs(rnd || 0) % best.length];
}

// 今天学什么：到期复习 → 摸底找到的漏洞 → 本年级新内容（每科最多 2 个）
function dailyPlan(states, opts) {
  const now = opts.now || Date.now();
  const size = opts.size || 5;
  const topics = content.topics;
  const plan = [];
  const used = {};
  function add(tid, kind, why) {
    if (used[tid] || !topics[tid]) return;
    used[tid] = true;
    const st = states[tid];
    plan.push({ topic: tid, name: topics[tid].name, subject: topics[tid].subject, kind: kind, why: why,
      stars: st ? stars(st.p) : 0, gradeLabel: content.gradeLabel(topics[tid].grade) });
  }
  const due = Object.keys(states).filter(function (tid) {
    const s = states[tid];
    return s.step >= 0 && s.next <= now && topics[tid] && opts.subjects.indexOf(topics[tid].subject) >= 0;
  }).sort(function (a, b) { return states[a].next - states[b].next; });
  due.slice(0, 2).forEach(function (tid) { add(tid, 'review', '该复习了'); });

  (opts.path || []).some(function (tid) {
    const st = states[tid];
    if (st && st.p >= MASTERED) return false;
    const blocked = (content.prereqs[tid] || []).some(function (e) {
      return e[1] === 'hard' && opts.path.indexOf(e[0]) >= 0 && (states[e[0]] ? states[e[0]].p : 0.5) < 0.55;
    });
    if (blocked) return false;
    add(tid, 'fix', '摸底发现的漏洞');
    return plan.length >= size - 1;
  });

  if (plan.length < size) {
    const frontier = [];
    opts.subjects.forEach(function (sub) {
      (content.bySubject[sub] || []).forEach(function (tid) {
        const t = topics[tid];
        if (t.grade !== opts.grade || used[tid]) return;
        const st = states[tid];
        if (st && st.p >= 0.8) return;
        const ok = (content.prereqs[tid] || []).every(function (e) {
          if (e[1] !== 'hard') return true;
          const ps = states[e[0]];
          const p = ps ? ps.p : (topics[e[0]].grade < opts.grade ? 0.8 : 0);
          return p >= 0.6;
        });
        if (ok) frontier.push(tid);
      });
    });
    frontier.sort(content.sortKey);
    const per = {};
    frontier.some(function (tid) {
      const sub = topics[tid].subject;
      if ((per[sub] || 0) >= 2) return false;
      per[sub] = (per[sub] || 0) + 1;
      add(tid, 'new', '新内容');
      return plan.length >= size;
    });
  }
  return plan;
}

module.exports = { MASTERED: MASTERED, stars: stars, newState: newState, record: record, fromDiagnosis: fromDiagnosis,
  pickPractice: pickPractice, dailyPlan: dailyPlan, bktUpdate: bktUpdate };
