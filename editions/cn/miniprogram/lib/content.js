// 课程内容：目录常驻主包，题目按科目放在分包里，用到时异步加载
const index = require('../data/index.js');

const topics = {};      // id -> {id, subject, grade, term, unit, name, order}
const prereqs = {};     // id -> [[先修 id, 'hard'|'soft']]
const dependents = {};  // id -> [[后续 id, 'hard'|'soft']]
const bySubject = {};   // subject -> [id]

index.topics.forEach(function (row) {
  const t = { id: row[0], subject: row[1], grade: row[2], term: row[3], unit: index.units[row[4]], name: row[5], order: row[6] };
  topics[t.id] = t;
  (bySubject[t.subject] = bySubject[t.subject] || []).push(t.id);
});
index.edges.forEach(function (e) {
  const s = e[2] ? 'hard' : 'soft';
  (prereqs[e[1]] = prereqs[e[1]] || []).push([e[0], s]);
  (dependents[e[0]] = dependents[e[0]] || []).push([e[1], s]);
});

const loaded = {};      // subject -> {topics, questions}
const questions = {};   // qid -> question
const byTopic = {};     // tid -> [question]

function toQuestion(row, tid) {
  const extra = row[7] || {};
  return {
    id: row[0], topic: tid, level: row[1], type: row[2], prompt: row[3], answer: row[4], explanation: row[5],
    choices: (row[6] || []).map(function (c) { return { key: c[0], text: c[1] }; }),
    accept: extra.accept || [], unordered: !!extra.unordered, percent: !!extra.percent, figure: extra.figure || ''
  };
}

function register(subject, data) {
  loaded[subject] = data;
  Object.keys(data.questions).forEach(function (tid) {
    byTopic[tid] = data.questions[tid].map(function (row) {
      const q = toQuestion(row, tid);
      questions[q.id] = q;
      return q;
    });
  });
}

// 分包异步加载。小程序以外（单元测试）直接用 require
function loadSubject(subject) {
  if (loaded[subject]) return Promise.resolve(loaded[subject]);
  const path = '../pkg_' + subject + '/data.js';
  let p;
  if (typeof require.async === 'function') {
    p = require.async(path);
  } else {
    p = Promise.resolve(require(path));
  }
  return p.then(function (data) { register(subject, data); return data; });
}

function detail(tid) {
  const t = topics[tid];
  if (!t) return null;
  const d = loaded[t.subject] && loaded[t.subject].topics[tid];
  return Object.assign({}, t, d ? { summary: d[0], goals: d[1], kind: d[2], domain: d[3] } : {});
}

function testable(tid) { return !!(byTopic[tid] && byTopic[tid].length); }

function sortKey(a, b) {
  const x = topics[a], y = topics[b];
  return (x.grade - y.grade) || (x.term - y.term) || (x.order - y.order);
}

function walk(start, map) {
  const out = {};
  const stack = (map[start] || []).map(function (e) { return e[0]; });
  while (stack.length) {
    const id = stack.pop();
    if (out[id]) continue;
    out[id] = true;
    (map[id] || []).forEach(function (e) { stack.push(e[0]); });
  }
  return out;
}
const ancCache = {}, descCache = {};
function ancestors(tid) { return ancCache[tid] || (ancCache[tid] = walk(tid, prereqs)); }
function descendants(tid) { return descCache[tid] || (descCache[tid] = walk(tid, dependents)); }

function ancestorsWithin(tids, depth) {
  const out = {};
  let frontier = tids.slice();
  for (let i = 0; i < depth && frontier.length; i++) {
    const next = [];
    frontier.forEach(function (t) {
      (prereqs[t] || []).forEach(function (e) {
        if (!out[e[0]]) { out[e[0]] = true; next.push(e[0]); }
      });
    });
    frontier = next;
  }
  return out;
}

// 先修在前；同一层按年级、学期、教材顺序
function topoSort(ids) {
  const set = {};
  ids.forEach(function (i) { if (topics[i]) set[i] = true; });
  const indeg = {};
  Object.keys(set).forEach(function (i) {
    indeg[i] = (prereqs[i] || []).filter(function (e) { return set[e[0]]; }).length;
  });
  let ready = Object.keys(indeg).filter(function (i) { return indeg[i] === 0; }).sort(sortKey);
  const out = [];
  while (ready.length) {
    const i = ready.shift();
    out.push(i);
    let changed = false;
    (dependents[i] || []).forEach(function (e) {
      if (set[e[0]]) {
        indeg[e[0]] -= 1;
        if (indeg[e[0]] === 0) { ready.push(e[0]); changed = true; }
      }
    });
    if (changed) ready.sort(sortKey);
  }
  // 有环时剩下的按顺序补上
  Object.keys(set).sort(sortKey).forEach(function (i) { if (out.indexOf(i) < 0) out.push(i); });
  return out;
}

function gradeLabel(g) { return index.grades[String(g)] || (g + ' 年级'); }

// 某科某年级的单元和知识点，按课本顺序
function units(subject, grade) {
  const ids = (bySubject[subject] || []).filter(function (id) { return topics[id].grade === grade; }).sort(sortKey);
  const out = [];
  ids.forEach(function (id) {
    const t = topics[id];
    let u = out[out.length - 1];
    if (!u || u.name !== t.unit) { u = { name: t.unit, topics: [] }; out.push(u); }
    u.topics.push(t);
  });
  return out;
}

function grades(subject) {
  const g = {};
  (bySubject[subject] || []).forEach(function (id) { g[topics[id].grade] = true; });
  return Object.keys(g).map(Number).sort(function (a, b) { return a - b; });
}

module.exports = {
  index: index, topics: topics, prereqs: prereqs, dependents: dependents, bySubject: bySubject,
  questions: questions, byTopic: byTopic, loadSubject: loadSubject, detail: detail, testable: testable,
  sortKey: sortKey, ancestors: ancestors, descendants: descendants, ancestorsWithin: ancestorsWithin,
  topoSort: topoSort, gradeLabel: gradeLabel, units: units, grades: grades,
  subjects: index.subjects, license: index.license
};
