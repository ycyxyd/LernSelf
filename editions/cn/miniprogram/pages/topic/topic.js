const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const mastery = require('../../lib/mastery.js');

Page({
  data: { loading: true, t: null, prereqs: [], next: [], stars: '', count: 0, attempts: 0 },

  onLoad(q) { this.id = q.id; },

  onShow() {
    const t = content.topics[this.id];
    if (!t) { wx.navigateBack(); return; }
    content.loadSubject(t.subject).then(() => {
      const d = content.detail(this.id);
      const st = store.state();
      const s = st.mastery[this.id];
      const n = s ? mastery.stars(s.p) : 0;
      const brief = (id) => ({ id: id, name: content.topics[id].name, grade: content.gradeLabel(content.topics[id].grade),
        stars: st.mastery[id] ? mastery.stars(st.mastery[id].p) : 0 });
      wx.setNavigationBarTitle({ title: d.name.slice(0, 16) });
      this.setData({
        loading: false,
        t: Object.assign({}, d, { gradeName: content.gradeLabel(d.grade), subjectName: content.subjects[d.subject],
          unitName: d.unit.replace(/^.*?册\s*/, '') }),
        prereqs: (content.prereqs[this.id] || []).map((e) => Object.assign(brief(e[0]), { hard: e[1] === 'hard' })),
        next: (content.dependents[this.id] || []).slice(0, 6).map((e) => brief(e[0])),
        stars: '★★★'.slice(0, n) + '☆☆☆'.slice(n),
        count: (content.byTopic[this.id] || []).length,
        attempts: s ? s.n : 0
      });
    }).catch(() => {
      this.setData({ loading: false });
      wx.showToast({ title: '内容加载失败，请稍后再试', icon: 'none' });
    });
  },

  practice() { wx.navigateTo({ url: '/pages/practice/practice?topic=' + this.id }); },
  diagnose() { wx.navigateTo({ url: '/pages/diagnose/diagnose?topic=' + this.id }); },
  open(e) { wx.navigateTo({ url: '/pages/topic/topic?id=' + e.currentTarget.dataset.id }); }
});
