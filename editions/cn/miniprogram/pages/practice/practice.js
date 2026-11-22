const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const mastery = require('../../lib/mastery.js');
const { judge } = require('../../lib/judge.js');

const ROUND = 5;

function starText(p) { const n = mastery.stars(p); return '★★★'.slice(0, n) + '☆☆☆'.slice(n); }

Page({
  data: { loading: true, name: '', q: null, result: null, index: 0, round: ROUND, correct: 0, finished: false,
    rest: false, restSeconds: 20, before: '', after: '' },

  onLoad(opts) {
    this.tid = opts.topic;
    this.mode = opts.mode === 'review' ? 'review' : 'practice';
    const t = content.topics[this.tid];
    if (!t) { wx.navigateBack(); return; }
    const set = store.settings();
    const today = store.todayStats(store.state());
    if (set.dailyMinutes > 0 && today.sec >= set.dailyMinutes * 60) {
      wx.showModal({ title: '今天学够了', content: '今天的学习时间已经到了，明天再来吧。家长可以在“我的 > 家长设置”里调整。',
        showCancel: false, success: () => wx.navigateBack() });
      return;
    }
    wx.setNavigationBarTitle({ title: t.name.slice(0, 16) });
    this.setData({ name: t.name, restSeconds: set.breakSeconds });
    content.loadSubject(t.subject).then(() => this.startRound()).catch(() => {
      wx.showToast({ title: '内容加载失败', icon: 'none' });
      this.setData({ loading: false });
    });
  },

  startRound() {
    const st = store.state();
    const s = st.mastery[this.tid];
    this.setData({ loading: false, index: 0, correct: 0, finished: false, before: starText(s ? s.p : 0.3) });
    this.nextQuestion();
  },

  nextQuestion() {
    const st = store.state();
    const s = st.mastery[this.tid];
    const q = mastery.pickPractice(this.tid, s ? s.p : 0.3, st.recent || [], Date.now() % 997);
    if (!q) { this.setData({ finished: true }); return; }
    this.started = Date.now();
    this.setData({ q: q, result: null });
  },

  onAnswer(e) {
    if (this.data.result) return;
    const q = this.data.q;
    let correct, reason = '', chosen = '';
    if (e.detail.self !== undefined) {
      correct = !!e.detail.self;
    } else {
      const r = judge(q, e.detail.text);
      if (r.correct === false && r.reason) {
        // 判题只在格式不对时给出 reason（没填、不是数字、个数不对）：提示后让孩子再改，不算错
        wx.showToast({ title: r.reason, icon: 'none' });
        return;
      }
      correct = !!r.correct;
      reason = r.reason;
      chosen = e.detail.text;
    }
    const st = store.state();
    st.mastery[this.tid] = mastery.record(st.mastery[this.tid], q, correct, this.mode);
    st.recent = [q.id].concat((st.recent || []).filter((x) => x !== q.id)).slice(0, 40);
    store.countAnswer(st, correct, (Date.now() - this.started) / 1000);
    store.saveState(st);
    this.setData({
      result: { correct: correct, answer: q.answer, explanation: q.explanation, reason: reason, chosen: chosen },
      correct: this.data.correct + (correct ? 1 : 0)
    });
  },

  next() {
    const index = this.data.index + 1;
    const st = store.state();
    if (store.needsBreak(st)) {
      this.pendingIndex = index;
      this.setData({ rest: true });
      return;
    }
    this.advance(index);
  },

  advance(index) {
    if (index >= ROUND) {
      const s = store.state().mastery[this.tid];
      this.setData({ finished: true, index: index, after: starText(s ? s.p : 0.3), q: null, result: null });
      return;
    }
    this.setData({ index: index });
    this.nextQuestion();
  },

  restDone() {
    const st = store.state();
    store.tookBreak(st);
    store.saveState(st);
    this.setData({ rest: false });
    this.advance(this.pendingIndex);
  },

  again() { this.startRound(); },
  back() { wx.navigateBack(); }
});
