// 自适应摸底（从服务器 diagnosis.py 移植）
// 每个知识点有一个“已掌握”概率；每一步挑信息量最大的点出题。答错出确认题；
// 答对提高先修的概率，答错压低后续的概率，并把先修拉进范围继续往低年级追，最后给出根因和学习路线。
const content = require('./content.js');

const MASTERED = 0.8, WEAK = 0.3, DEFAULT_BUDGET = 15, SCREEN_BUDGET = 30, ANCESTOR_DEPTH = 4;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function prior(tid, refGrade) {
  const gap = refGrade - content.topics[tid].grade;
  return Math.max(0.5, Math.min(0.85, 0.5 + 0.1 * gap));
}

function keys(obj) { return Object.keys(obj); }

// mode: 'target' 针对一个或几个知识点；'screen' 整册筛查
function create(targets, mode, known) {
  mode = mode || 'target';
  known = known || {};
  targets = targets.filter(function (t, i) { return content.topics[t] && targets.indexOf(t) === i; });
  if (!targets.length) throw new Error('no topics');
  const refGrade = Math.max.apply(null, targets.map(function (t) { return content.topics[t].grade; }));
  const scopeSet = content.ancestorsWithin(targets, mode === 'screen' ? 1 : ANCESTOR_DEPTH);
  targets.forEach(function (t) { scopeSet[t] = true; });
  const order = content.topoSort(keys(scopeSet));
  const belief = {};
  order.forEach(function (t) { belief[t] = known[t] !== undefined ? known[t] : prior(t, refGrade); });
  targets.forEach(function (t) { belief[t] = known[t] !== undefined ? known[t] : Math.min(belief[t], 0.5); });
  return {
    id: String(Date.now()), mode: mode, targets: targets, order: order, belief: belief, asked: {}, log: [],
    budget: mode === 'screen' ? SCREEN_BUDGET : DEFAULT_BUDGET, seed: String(Math.random()).slice(2, 10),
    current: null, done: false, started: Date.now()
  };
}

function uncertain(p) { return p > WEAK && p < MASTERED; }
function entropy(p) { p = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)); }

function needsConfirm(s, tid) {
  const a = s.asked[tid] || [];
  return a.length === 1 && a[0].ok && a[0].g && s.mode === 'target' && s.targets.indexOf(tid) >= 0;
}

function concluded(s, tid) {
  const a = s.asked[tid] || [];
  if (a.length >= 2) return true;
  return a.length === 1 && a[0].ok && !(needsConfirm(s, tid) && s.belief[tid] < MASTERED);
}

function questionFor(s, tid, attempt) {
  const prev = s.asked[tid] || [];
  const used = prev.map(function (x) { return x.q; });
  const all = content.byTopic[tid] || [];
  let pool = all.filter(function (q) { return used.indexOf(q.id) < 0 && q.type !== 'self'; });
  if (!pool.length) pool = all.filter(function (q) { return used.indexOf(q.id) < 0; });
  if (!pool.length) return null;
  let cand;
  if (attempt === 1 || (prev.length && prev[0].ok)) {
    cand = pool.filter(function (q) { return q.level <= 2; });
    if (!cand.length) cand = pool;
  } else {
    const low = Math.min.apply(null, pool.map(function (q) { return q.level; }));
    cand = pool.filter(function (q) { return q.level === low; });
  }
  cand = cand.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  return cand[hash(s.seed + '|' + tid + '|' + attempt) % cand.length];
}

function pickTopic(s) {
  const askedIds = keys(s.asked);
  for (let i = 0; i < askedIds.length; i++) {
    const tid = askedIds[i], a = s.asked[tid];
    if (a.length === 1 && (!a[0].ok || needsConfirm(s, tid)) && questionFor(s, tid, 2)) return tid;
  }
  const scope = {};
  s.order.forEach(function (t) { scope[t] = true; });
  let best = null, bestScore = -1;
  s.order.forEach(function (tid, pos) {
    const p = s.belief[tid];
    if (!content.testable(tid) || concluded(s, tid) || !uncertain(p)) return;
    if (!questionFor(s, tid, (s.asked[tid] || []).length + 1)) return;
    const anc = keys(content.ancestors(tid)).filter(function (a) { return scope[a] && uncertain(s.belief[a]); });
    const desc = keys(content.descendants(tid)).filter(function (d) { return scope[d] && uncertain(s.belief[d]); });
    const gain = 1 + p * anc.length + (1 - p) * desc.length;
    const score = entropy(p) * gain * (s.targets.indexOf(tid) >= 0 ? 1.4 : 1) - pos * 1e-6;
    if (score > bestScore) { best = tid; bestScore = score; }
  });
  return best;
}

function nextItem(s) {
  if (s.done) return null;
  if (s.current) {
    const q = content.questions[s.current.q];
    if (q) return { topic: s.current.t, question: q, attempt: s.current.n };
  }
  if (s.log.length >= s.budget) { s.done = true; return null; }
  const tid = pickTopic(s);
  if (!tid) { s.done = true; return null; }
  const n = (s.asked[tid] || []).length + 1;
  const q = questionFor(s, tid, n);
  if (!q) { s.done = true; return null; }
  s.current = { t: tid, q: q.id, n: n };
  return { topic: tid, question: q, attempt: n };
}

function apply(s, correct, answerText) {
  const cur = s.current;
  if (!cur) throw new Error('no current question');
  const tid = cur.t, qid = cur.q;
  s.current = null;
  const q = content.questions[qid];
  (s.asked[tid] = s.asked[tid] || []).push({ q: qid, ok: !!correct, g: !!(q && q.type === 'choice') });
  s.log.push({ t: tid, q: qid, ok: !!correct, a: String(answerText || '').slice(0, 100) });
  const attempts = s.asked[tid];
  const b = s.belief;
  const priorP = b[tid];
  const scope = {};
  s.order.forEach(function (t) { scope[t] = true; });

  function liftAncestors(hard, soft) {
    const frontier = [[tid, 1]];
    const seen = {};
    while (frontier.length) {
      const item = frontier.pop();
      (content.prereqs[item[0]] || []).forEach(function (e) {
        const p = e[0];
        if (!scope[p] || seen[p]) return;
        seen[p] = true;
        const target = (e[1] === 'hard' ? hard : soft) * item[1] + (1 - item[1]) * b[p];
        if (!s.asked[p]) b[p] = Math.max(b[p], target);
        frontier.push([p, item[1] * 0.97]);
      });
    }
  }

  const firstOk = attempts[0].ok;
  if (correct && attempts.length === 1 && needsConfirm(s, tid) && questionFor(s, tid, 2)) {
    b[tid] = 0.75; liftAncestors(0.8, 0.75);
  } else if (correct && attempts.length === 1) {
    b[tid] = 0.92; liftAncestors(0.9, 0.84);
  } else if (correct && firstOk) {
    b[tid] = 0.93; liftAncestors(0.9, 0.84);
  } else if (correct) {
    b[tid] = 0.62; liftAncestors(0.82, 0.7);
  } else if (attempts.length === 2 && firstOk) {
    b[tid] = 0.5;
  } else if (attempts.length === 1 && priorP > 0.45 && questionFor(s, tid, 2)) {
    b[tid] = 0.4;
  } else {
    b[tid] = 0.08;
    keys(content.descendants(tid)).forEach(function (d) {
      if (scope[d] && !s.asked[d]) b[d] = Math.min(b[d], 0.28);
    });
    let added = false;
    (content.prereqs[tid] || []).forEach(function (e) {
      const p = e[0];
      if (!scope[p]) {
        if (s.mode === 'screen' && e[1] !== 'hard') return;
        b[p] = 0.6; scope[p] = true; added = true;
      }
      if (!s.asked[p]) b[p] = Math.min(b[p], e[1] === 'hard' ? 0.55 : 0.7);
    });
    if (added) s.order = content.topoSort(keys(scope));
  }
}

function statusOf(s, tid) {
  const p = s.belief[tid];
  const a = s.asked[tid] || [];
  if (p >= MASTERED) return 'mastered';
  if (p <= WEAK || (a.length === 1 && !a[0].ok && s.done)) return 'weak';
  if (a.length && a.some(function (x) { return x.ok; })) return 'shaky';
  return 'unknown';
}

function summarize(s) {
  const order = s.order;
  const st = {};
  order.forEach(function (t) { st[t] = statusOf(s, t); });
  const scope = {};
  order.forEach(function (t) { scope[t] = true; });
  const weak = order.filter(function (t) { return st[t] === 'weak'; });
  const shaky = order.filter(function (t) { return st[t] === 'shaky'; });
  const roots = weak.filter(function (t) {
    return !(content.prereqs[t] || []).some(function (e) { return scope[e[0]] && st[e[0]] === 'weak'; });
  });
  const toward = {};
  s.targets.forEach(function (t) { toward[t] = true; keys(content.ancestors(t)).forEach(function (a) { toward[a] = true; }); });
  const reach = {};
  roots.concat(shaky).forEach(function (r) {
    reach[r] = true;
    keys(content.descendants(r)).forEach(function (d) { if (scope[d]) reach[d] = true; });
  });
  const pathIds = content.topoSort(keys(reach).filter(function (t) { return toward[t] && scope[t]; }))
    .filter(function (t) { return st[t] !== 'mastered'; });
  function brief(t) {
    const tp = content.topics[t];
    return { id: t, name: tp.name, grade: tp.grade, gradeLabel: content.gradeLabel(tp.grade), unit: tp.unit,
      status: st[t], isRoot: roots.indexOf(t) >= 0, isTarget: s.targets.indexOf(t) >= 0 };
  }
  const tested = {};
  keys(s.asked).forEach(function (t) { tested[t] = st[t]; });
  const counts = { mastered: 0, shaky: 0, weak: 0, unknown: 0 };
  order.forEach(function (t) { counts[st[t]] += 1; });
  return {
    id: s.id, mode: s.mode, done: s.done, asked: s.log.length, budget: s.budget,
    correct: s.log.filter(function (x) { return x.ok; }).length,
    targets: s.targets.map(brief), roots: roots.map(brief), path: pathIds.map(brief), counts: counts,
    beliefs: s.belief, tested: tested
  };
}

module.exports = { create: create, nextItem: nextItem, apply: apply, summarize: summarize, statusOf: statusOf };
