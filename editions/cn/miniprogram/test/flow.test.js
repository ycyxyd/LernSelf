// 页面逻辑流程测试：模拟 wx、Page，按孩子的使用顺序走一遍：node test/flow.test.js
const assert = require('assert');
const path = require('path');

const storage = {};
const nav = [];
global.wx = {
  getStorageSync: (k) => (k in storage ? JSON.parse(JSON.stringify(storage[k])) : ''),
  setStorageSync: (k, v) => { storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: (o) => nav.push('toast:' + o.title),
  showModal: (o) => { nav.push('modal:' + o.title); if (o.success) o.success({ confirm: true }); },
  navigateTo: (o) => nav.push('nav:' + o.url), redirectTo: (o) => nav.push('redirect:' + o.url),
  switchTab: (o) => nav.push('tab:' + o.url), navigateBack: () => nav.push('back'),
  setNavigationBarTitle: () => {}, setClipboardData: () => {}, createInnerAudioContext: () => ({ play() {} })
};
global.setTimeout = (fn) => { fn(); return 0; };
let lastDef = null;
global.Page = (def) => { lastDef = def; };
global.getApp = () => ({ globalData: {} });

function page(name, query) {
  const file = path.join(__dirname, '..', 'pages', name, name + '.js');
  delete require.cache[require.resolve(file)];
  require(file);
  const def = lastDef;
  const inst = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data || {})) });
  inst.setData = function (patch) { Object.assign(this.data, patch); };
  Object.keys(def).forEach((k) => { if (typeof def[k] === 'function') inst[k] = def[k].bind(inst); });
  return inst;
}
const ev = (dataset, detail) => ({ currentTarget: { dataset: dataset || {} }, detail: detail || {} });
const flush = () => new Promise((r) => setImmediate(r));

(async () => {
  // 1 新建档案
  const index0 = page('index'); index0.onShow();
  assert.strictEqual(index0.data.profile, null);
  const prof = page('profile'); prof.onLoad({});
  prof.typed(ev({}, { value: '小雨' }));
  prof.pickGrade(ev({}, { value: 3 }));          // 四年级
  prof.save();
  assert(nav.pop().startsWith('tab:/pages/index'));

  // 2 今日计划
  const index = page('index'); index.onShow();
  assert.strictEqual(index.data.profile.name, '小雨');
  assert(index.data.plan.length >= 2, 'plan');
  assert(index.data.diagTodo.length === 3);

  // 3 数学摸底：会的答对，不会的答错（四年级以下的都会）
  const content = require('../lib/content.js');
  const diag = page('diagnose'); diag.onLoad({ subject: 'math' });
  await content.loadSubject('math'); await flush();
  diag.start();
  assert.strictEqual(diag.data.stage, 'test');
  let n = 0;
  while (diag.data.stage === 'test' && n < 40) {
    const q = diag.data.q;
    const knows = content.topics[q.topic].grade < 4;
    const text = q.type === 'choice' ? (knows ? q.answer : q.choices.map((c) => c.key).find((k) => k !== q.answer)) : (knows ? q.answer : '9999');
    if (q.type === 'self') diag.onAnswer(ev({}, { self: knows })); else diag.onAnswer(ev({}, { text: text }));
    if (diag.data.rest) diag.restDone();
    n++;
  }
  assert.strictEqual(diag.data.stage, 'result');
  assert(diag.data.summary.asked >= 5 && diag.data.summary.path.length >= 1, 'diag result');
  diag.accept();
  const store = require('../lib/store.js');
  assert(store.state().path.length >= 1 && store.state().diag.math);

  // 4 计划里出现补漏，练习一组
  const index2 = page('index'); index2.onShow();
  assert(index2.data.plan.some((p) => p.kind === 'fix'), 'fix in plan');
  const tid = index2.data.plan.find((p) => p.kind === 'fix').topic;
  const pr = page('practice'); pr.onLoad({ topic: tid });
  await flush(); await flush();
  assert(pr.data.q, 'practice question');
  for (let i = 0; i < 5; i++) {
    const q = pr.data.q;
    if (q.type === 'self') pr.onAnswer(ev({}, { self: true })); else pr.onAnswer(ev({}, { text: q.answer }));
    assert(pr.data.result && pr.data.result.correct !== false, 'answer judged correct ' + q.id);
    pr.next();
    if (pr.data.rest) { pr.restDone(); }
  }
  assert(pr.data.finished && pr.data.correct === 5);
  // 格式不对时只提示，不算错
  pr.again();
  const before = store.todayStats(store.state()).q;
  const q2 = pr.data.q;
  if (q2.type === 'numeric') { pr.onAnswer(ev({}, { text: 'abc' })); assert(!pr.data.result && store.todayStats(store.state()).q === before); }

  // 5 课程和知识点
  const courses = page('courses'); courses.onShow();
  assert(courses.data.units.length > 0 && courses.data.gradeNames[courses.data.gradeIndex] === '四年级');
  courses.tapSubject(ev({ id: 'chinese' }));
  assert(courses.data.units.length > 0);
  const topic = page('topic'); topic.onLoad({ id: tid }); topic.onShow(); await flush(); await flush();
  assert(topic.data.t && topic.data.count > 0);

  // 6 背单词
  const words = page('words'); words.onShow(); await flush(); await flush();
  assert(words.data.ready && words.data.ov.total > 0);
  words.start();
  let steps = 0;
  while (words.data.stage === 'session' && steps < 200) {
    const it = words.data.item;
    if (words.data.task === 'card') words.nextTask();
    else if (words.data.task === 'choice') { words.pick(ev({ g: it.gloss })); assert(words.data.ok === true); words.nextTask(); }
    else { words.typed(ev({}, { value: it.word })); words.checkSpell(); words.nextTask(); }
    if (words.data.rest) words.restDone();
    steps++;
  }
  assert.strictEqual(words.data.stage, 'home');
  assert(words.data.ov.newToday === 10 && words.data.ov.learned === 10);

  // 7 家长设置
  const me = page('me'); me.onShow();
  me.openGate();
  me.gateTyped(ev({}, { value: me.gateAnswer }));
  me.gateCheck();
  assert(me.data.unlocked);
  me.setBreakEvery(ev({}, { value: 1 }));        // 每 5 题
  assert.strictEqual(store.settings().breakEvery, 5);
  me.setDailyMin(ev({}, { value: 1 }));          // 20 分钟
  assert.strictEqual(store.settings().dailyMinutes, 20);
  assert.strictEqual(me.data.week.length, 7);

  // 8 学习时间到了就不能再练
  const st = store.state(); st.days[store.today()].sec = 20 * 60; store.saveState(st);
  const pr2 = page('practice'); pr2.onLoad({ topic: tid });
  assert(nav.some((x) => x === 'modal:今天学够了'));

  // 9 关于页
  const about = page('about');
  assert(about.data.lic.contentLicense === 'CC BY-NC 4.0');

  console.log('flow ok:', n, 'diagnosis answers,', steps, 'vocab steps');
})().catch((e) => { console.error(e); process.exit(1); });
