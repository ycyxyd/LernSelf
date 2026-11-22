// 引擎测试（不依赖微信）：node test/engine.test.js
const assert = require('assert');
const content = require('../lib/content.js');
const { judge } = require('../lib/judge.js');
const mastery = require('../lib/mastery.js');
const diagnosis = require('../lib/diagnosis.js');
const vocab = require('../lib/vocab.js');
const store = require('../lib/store.js');

let passed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(() => { passed++; console.log('ok  ', name); },
    (e) => { console.error('FAIL', name, '\n', e); process.exitCode = 1; });
}

(async () => {
  await test('目录和先修关系', () => {
    assert.strictEqual(Object.keys(content.topics).length, 2222);
    const order = content.topoSort(Object.keys(content.topics));
    const pos = {}; order.forEach((t, i) => { pos[t] = i; });
    let checked = 0;
    Object.keys(content.prereqs).forEach((t) => content.prereqs[t].forEach((e) => {
      if (pos[e[0]] > pos[t]) throw new Error('order ' + e[0] + ' > ' + t); checked++;
    }));
    assert(checked > 3000);
    assert(content.units('math', 3).length > 3);
  });

  await test('四个科目的分包都能加载', async () => {
    for (const s of Object.keys(content.subjects)) await content.loadSubject(s);
    assert.strictEqual(Object.keys(content.questions).length, 9035);
    assert(content.detail('cnm_p089').summary);
  });

  await test('每道题的参考答案都判为正确', () => {
    const bad = [];
    Object.values(content.questions).forEach((q) => {
      if (q.type === 'self') return;
      const r = judge(q, q.answer);
      if (r.correct !== true) bad.push(q.id + ' ' + q.type + ' ' + q.answer + ' ' + r.reason);
    });
    assert.deepStrictEqual(bad.slice(0, 10), []);
  });

  await test('判题细节', () => {
    const q = { type: 'numeric', answer: '0.75', accept: [] };
    assert(judge(q, '3/4').correct && judge(q, '75%').correct && judge(q, '0.75').correct && !judge(q, '0.7').correct);
    assert(judge({ type: 'numeric', answer: '5,3', accept: [] }, '5余3').correct);
    assert(judge({ type: 'numeric', answer: '5,3', accept: [] }, '5；3').correct);
    assert(judge({ type: 'numeric', answer: '1200', accept: [] }, '1,200').correct);
    assert(judge({ type: 'numeric', answer: '20', accept: [] }, '20 m/s').correct);
    assert(judge({ type: 'choice', answer: 'B', accept: [] }, 'b').correct);
    assert(judge({ type: 'short', answer: '对称轴', accept: ['对称线'] }, ' 对称线。').correct);
  });

  await test('摸底：全会和全不会', () => {
    const grade5 = content.bySubject.math.filter((t) => content.topics[t].grade === 5 && content.testable(t)).sort(content.sortKey);
    const target = grade5[grade5.length - 1];
    for (const ok of [true, false]) {
      const s = diagnosis.create([target], 'target');
      let n = 0;
      while (diagnosis.nextItem(s)) { diagnosis.apply(s, ok, ''); n++; assert(n <= 20); }
      const sum = diagnosis.summarize(s);
      assert(s.done && sum.asked > 0 && sum.asked <= s.budget);
      if (ok) assert.strictEqual(sum.roots.length, 0);
      else assert(sum.roots.length >= 1 && sum.path.length >= 1);
    }
    const screen = diagnosis.create(grade5.slice(0, 8), 'screen');
    let k = 0;
    while (diagnosis.nextItem(screen)) { diagnosis.apply(screen, k % 3 !== 0, ''); k++; }
    assert(screen.done && k <= 30);
  });

  await test('掌握度和每日计划', () => {
    const q = content.byTopic[content.bySubject.math.find((t) => content.testable(t))][0];
    let s = null;
    for (let i = 0; i < 8; i++) s = mastery.record(s, q, true, 'practice');
    assert(s.p >= mastery.MASTERED && s.step >= 0 && s.next > Date.now());
    const plan = mastery.dailyPlan({}, { grade: 3, subjects: ['math', 'chinese'], path: [] });
    assert(plan.length >= 2 && plan.every((p) => p.kind === 'new'));
    const pick = mastery.pickPractice(plan[0].topic, 0.3, [], 3);
    assert(pick && pick.topic === plan[0].topic);
  });

  await test('背单词', async () => {
    await vocab.load();
    const sess = vocab.session({}, 'primary', 10);
    assert.strictEqual(sess.newCount, 10);
    sess.items.forEach((it) => assert(it.choices.length >= 2 && it.choices.indexOf(it.gloss) >= 0));
    const st = vocab.applyResult(null, sess.items[0].word.id, 'good');
    assert(st.step === 1 && st.due > Date.now());
    assert(vocab.overview({ [st.w]: st }, 'primary').learned === 1);
  });

  await test('本地存储和休息提醒', () => {
    const p = store.addProfile({ name: '小雨', grade: 4, avatar: 2 });
    assert.strictEqual(store.current().id, p.id);
    const st = store.state();
    for (let i = 0; i < 8; i++) store.countAnswer(st, true, 10);
    assert(store.needsBreak(st));
    store.tookBreak(st);
    assert(!store.needsBreak(st));
    store.saveState(st);
    assert.strictEqual(store.todayStats(store.state()).q, 8);
  });

  console.log(passed + ' passed');
})();
