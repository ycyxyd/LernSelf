const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const mastery = require('../../lib/mastery.js');

Page({
  data: { profile: null, plan: [], stats: null, diagTodo: [], vocabHint: '' },

  onShow() {
    const profile = store.current();
    if (!profile) { this.setData({ profile: null }); return; }
    const st = store.state();
    const plan = mastery.dailyPlan(st.mastery, { grade: Math.min(profile.grade, 12), subjects: profile.subjects, path: st.path, size: 5 })
      .map((p) => Object.assign(p, {
        subjectName: content.subjects[p.subject],
        kindText: { review: '复习', fix: '补漏', new: '新课' }[p.kind],
        starText: p.kind === 'new' && !p.stars ? '' : '★★★'.slice(0, p.stars) + '☆☆☆'.slice(p.stars)
      }));
    const today = store.todayStats(st);
    const diagTodo = profile.subjects.filter((s) => !st.diag[s]).map((s) => ({ id: s, name: content.subjects[s] }));
    this.setData({
      profile: Object.assign({}, profile, { gradeName: content.gradeLabel(profile.grade), initial: profile.name.slice(0, 1) }),
      plan: plan,
      diagTodo: diagTodo,
      stats: { q: today.q, rate: today.q ? Math.round(today.ok * 100 / today.q) : 0, min: Math.round(today.sec / 60) }
    });
  },

  createProfile() { wx.navigateTo({ url: '/pages/profile/profile' }); },
  openTopic(e) { wx.navigateTo({ url: '/pages/practice/practice?topic=' + e.currentTarget.dataset.id + '&mode=' + e.currentTarget.dataset.kind }); },
  startDiag(e) { wx.navigateTo({ url: '/pages/diagnose/diagnose?subject=' + e.currentTarget.dataset.id }); },
  openWords() { wx.switchTab({ url: '/pages/words/words' }); },
  switchProfile() { wx.switchTab({ url: '/pages/me/me' }); },
  onShareAppMessage() { return { title: 'LernSelf 自学：按课本一步步学', path: '/pages/index/index' }; }
});
