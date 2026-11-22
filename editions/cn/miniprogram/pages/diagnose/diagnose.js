const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const mastery = require('../../lib/mastery.js');
const diagnosis = require('../../lib/diagnosis.js');
const { judge } = require('../../lib/judge.js');

Page({
  data: { stage: 'intro', title: '', subjectName: '', q: null, result: null, asked: 0, budget: 15, summary: null,
    rest: false, restSeconds: 20 },

  onLoad(opts) {
    const profile = store.current();
    if (!profile) { wx.redirectTo({ url: '/pages/profile/profile' }); return; }
    if (opts.topic && content.topics[opts.topic]) {
      this.subject = content.topics[opts.topic].subject;
      this.targets = [opts.topic];
      this.mode = 'target';
      this.setData({ title: content.topics[opts.topic].name });
    } else {
      this.subject = opts.subject || 'math';
      const grades = content.grades(this.subject);
      const want = Number(opts.grade) || Math.min(profile.grade, 12);
      const grade = grades.indexOf(want) >= 0 ? want : (grades.filter((g) => g <= want).pop() || grades[0]);
      this.grade = grade;
      this.mode = 'screen';
      this.setData({ title: content.gradeLabel(grade) + content.subjects[this.subject] });
    }
    this.setData({ subjectName: content.subjects[this.subject], restSeconds: store.settings().breakSeconds });
    content.loadSubject(this.subject).then(() => {
      if (this.mode === 'screen') {
        this.targets = content.bySubject[this.subject].filter((t) => content.topics[t].grade === this.grade && content.testable(t))
          .sort(content.sortKey);
      }
      this.loaded = true;
    });
  },

  start() {
    if (!this.loaded || !this.targets || !this.targets.length) { wx.showToast({ title: '内容还在加载', icon: 'none' }); return; }
    const st = store.state();
    const known = {};
    Object.keys(st.mastery).forEach((t) => { if (st.mastery[t].n >= 3) known[t] = st.mastery[t].p; });
    this.session = diagnosis.create(this.targets, this.mode, known);
    this.setData({ stage: 'test', budget: this.session.budget });
    this.ask();
  },

  ask() {
    const item = diagnosis.nextItem(this.session);
    if (!item) { this.finish(); return; }
    this.started = Date.now();
    this.setData({ q: item.question, result: null, asked: this.session.log.length });
  },

  onAnswer(e) {
    if (this.data.result) return;
    const q = this.data.q;
    let correct;
    if (e.detail.self !== undefined) correct = !!e.detail.self;
    else {
      const r = judge(q, e.detail.text);
      if (r.correct === false && r.reason) { wx.showToast({ title: r.reason, icon: 'none' }); return; }
      correct = !!r.correct;
    }
    diagnosis.apply(this.session, correct, e.detail.text || '');
    const st = store.state();
    store.countAnswer(st, correct, (Date.now() - this.started) / 1000);
    store.saveState(st);
    // 摸底时不讲解，只标出对错，马上下一题
    this.setData({ result: { correct: correct, answer: q.answer, explanation: '', reason: '', chosen: e.detail.text || '' } });
    setTimeout(() => {
      if (store.needsBreak(store.state())) { this.setData({ rest: true }); return; }
      this.ask();
    }, 700);
  },

  restDone() {
    const st = store.state();
    store.tookBreak(st);
    store.saveState(st);
    this.setData({ rest: false });
    this.ask();
  },

  finish() {
    const sum = diagnosis.summarize(this.session);
    this.summary = sum;
    const tag = (x) => Object.assign(x, { statusText: { weak: '没掌握', shaky: '不太稳', mastered: '已掌握', unknown: '未测' }[x.status] });
    this.setData({ stage: 'result', summary: {
      asked: sum.asked, correct: sum.correct, counts: sum.counts,
      roots: sum.roots.map(tag), path: sum.path.slice(0, 20).map(tag), more: Math.max(0, sum.path.length - 20)
    } });
  },

  accept() {
    const sum = this.summary;
    const st = store.state();
    const init = mastery.fromDiagnosis(sum.beliefs, sum.tested);
    Object.keys(init).forEach((t) => {
      const s = st.mastery[t] || mastery.newState();
      if (s.n < 3) s.p = init[t];
      st.mastery[t] = s;
    });
    const others = (st.path || []).filter((t) => content.topics[t] && content.topics[t].subject !== this.subject);
    st.path = others.concat(sum.path.map((x) => x.id));
    st.diag[this.subject] = { at: Date.now(), counts: sum.counts, roots: sum.roots.map((x) => x.name).slice(0, 5) };
    store.saveState(st);
    wx.switchTab({ url: '/pages/index/index' });
  },

  open(e) { wx.navigateTo({ url: '/pages/topic/topic?id=' + e.currentTarget.dataset.id }); }
});
