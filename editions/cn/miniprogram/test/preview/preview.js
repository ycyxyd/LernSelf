// 走一遍流程，在关键步骤把页面渲染成 HTML，再用 Playwright 截图
const path = require('path'); const fs = require('fs');
const MP = process.env.MP_ROOT; const OUT = process.argv[2];
const { html } = require('./render.js');
const storage = {};
global.wx = { getStorageSync: (k) => (k in storage ? JSON.parse(JSON.stringify(storage[k])) : ''), setStorageSync: (k, v) => { storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: (k) => { delete storage[k]; }, showToast() {}, showModal(o) { if (o.success) o.success({ confirm: true }); }, navigateTo() {}, redirectTo() {},
  switchTab() {}, navigateBack() {}, setNavigationBarTitle() {}, createInnerAudioContext: () => ({ play() {} }) };
const realTimeout = global.setTimeout; global.setTimeout = (fn) => { fn(); return 0; };
let lastDef; global.Page = (d) => { lastDef = d; };
function page(name) {
  const file = path.join(MP, 'pages', name, name + '.js'); delete require.cache[require.resolve(file)]; require(file);
  const inst = Object.assign({}, lastDef, { data: JSON.parse(JSON.stringify(lastDef.data || {})) });
  inst.setData = function (p) { Object.assign(this.data, p); };
  Object.keys(lastDef).forEach((k) => { if (typeof lastDef[k] === 'function') inst[k] = lastDef[k].bind(inst); });
  return inst;
}
const ev = (ds, d) => ({ currentTarget: { dataset: ds || {} }, detail: d || {} });
const flush = () => new Promise((r) => setImmediate(r));
const shots = [];
function snap(name, pg, data, title, tab) { shots.push({ name, html: html(pg, Object.assign({ __title: title }, JSON.parse(JSON.stringify(data))), tab) }); }

(async () => {
  const content = require(path.join(MP, 'lib/content.js'));
  const i0 = page('index'); i0.onShow(); snap('01-welcome', 'index', i0.data, '今日', '今日');
  const pf = page('profile'); pf.onLoad({}); pf.typed(ev({}, { value: '小雨' })); pf.pickGrade(ev({}, { value: 3 })); snap('02-profile', 'profile', pf.data, '新建档案');
  pf.save();
  const dg = page('diagnose'); dg.onLoad({ subject: 'math' }); await content.loadSubject('math'); await flush();
  snap('03-diag-intro', 'diagnose', dg.data, '摸底测评');
  dg.start(); let n = 0, gotNumeric = false;
  while (dg.data.stage === 'test' && n < 40) {
    const q = dg.data.q; const knows = content.topics[q.topic].grade < 4;
    if (!gotNumeric && q.type === 'numeric') { snap('04-diag-numeric', 'diagnose', dg.data, '摸底测评'); gotNumeric = true; }
    if (q.type === 'self') dg.onAnswer(ev({}, { self: knows }));
    else dg.onAnswer(ev({}, { text: q.type === 'choice' ? (knows ? q.answer : q.choices.find((c) => c.key !== q.answer).key) : (knows ? q.answer : '9999') }));
    if (dg.data.rest) dg.restDone(); n++;
  }
  snap('05-diag-result', 'diagnose', dg.data, '摸底测评'); dg.accept();
  const ix = page('index'); ix.onShow(); snap('06-today', 'index', ix.data, '今日', '今日');
  const tid = ix.data.plan[0].topic;
  const pr = page('practice'); pr.onLoad({ topic: tid }); await flush(); await flush();
  const q = pr.data.q;
  if (q.type === 'choice') pr.onAnswer(ev({}, { text: q.choices.find((c) => c.key !== q.answer).key })); else pr.onAnswer(ev({}, { text: '7' }));
  snap('07-practice-feedback', 'practice', pr.data, content.topics[tid].name);
  pr.setData({ rest: true }); snap('08-rest', 'practice', pr.data, content.topics[tid].name);
  const cs = page('courses'); cs.onShow(); snap('09-courses', 'courses', cs.data, '课程', '课程');
  const tp = page('topic'); tp.onLoad({ id: tid }); tp.onShow(); await flush(); await flush(); snap('10-topic', 'topic', tp.data, content.topics[tid].name);
  const wd = page('words'); wd.onShow(); await flush(); await flush(); snap('11-words', 'words', wd.data, '背单词', '单词');
  wd.start(); snap('12-word-card', 'words', wd.data, '背单词', '单词'); wd.nextTask(); snap('13-word-choice', 'words', wd.data, '背单词', '单词');
  wd.pick(ev({ g: wd.data.item.choices.find((c) => c !== wd.data.item.gloss) })); snap('14-word-wrong', 'words', wd.data, '背单词', '单词');
  const me = page('me'); me.onShow(); me.openGate(); snap('15-gate', 'me', me.data, '我的', '我的');
  me.gateTyped(ev({}, { value: me.gateAnswer })); me.gateCheck(); snap('16-me', 'me', me.data, '我的', '我的');
  const ab = page('about'); snap('17-about', 'about', ab.data, '关于');
  fs.mkdirSync(OUT, { recursive: true });
  global.setTimeout = realTimeout; const { chromium } = require("playwright"); const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 375, height: 760 }, deviceScaleFactor: 1 });
  for (const s of shots) { await p.setContent(s.html, { waitUntil: 'load' }); await p.screenshot({ path: path.join(OUT, s.name + '.png'), fullPage: true }); }
  await b.close(); console.log(shots.length + ' previews');
})().catch((e) => { console.error(e); process.exit(1); });
