const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const mastery = require('../../lib/mastery.js');

Page({
  data: { subjects: [], subject: 'math', grades: [], gradeNames: [], gradeIndex: 0, units: [] },

  onShow() {
    const profile = store.current();
    const ids = Object.keys(content.subjects);
    const subjects = ids.map((s) => ({ id: s, name: content.subjects[s] }));
    const subject = this.data.subjects.length ? this.data.subject : ((profile && profile.subjects[0]) || 'math');
    this.setData({ subjects: subjects });
    this.selectSubject(subject, profile ? profile.grade : null);
  },

  selectSubject(subject, preferGrade) {
    const grades = content.grades(subject);
    let gi = this.data.subject === subject && this.data.grades.length ? this.data.gradeIndex : 0;
    if (preferGrade) {
      const exact = grades.indexOf(Math.min(preferGrade, 12));
      gi = exact >= 0 ? exact : grades.filter((g) => g <= preferGrade).length - 1;
      if (gi < 0) gi = 0;
    }
    this.setData({ subject: subject, grades: grades, gradeNames: grades.map(content.gradeLabel), gradeIndex: gi });
    this.render();
  },

  render() {
    const st = store.state();
    const grade = this.data.grades[this.data.gradeIndex];
    const units = content.units(this.data.subject, grade).map((u) => ({
      name: u.name.replace(/^.*?册\s*/, ''),
      topics: u.topics.map((t) => {
        const s = st.mastery[t.id];
        const n = s ? mastery.stars(s.p) : 0;
        return { id: t.id, name: t.name, stars: s ? '★★★'.slice(0, n) + '☆☆☆'.slice(n) : '', started: !!s };
      })
    }));
    this.setData({ units: units });
  },

  tapSubject(e) { this.selectSubject(e.currentTarget.dataset.id, null); },
  pickGrade(e) { this.setData({ gradeIndex: Number(e.detail.value) }); this.render(); },
  openTopic(e) { wx.navigateTo({ url: '/pages/topic/topic?id=' + e.currentTarget.dataset.id }); },
  diagnose() {
    wx.navigateTo({ url: '/pages/diagnose/diagnose?subject=' + this.data.subject + '&grade=' + this.data.grades[this.data.gradeIndex] });
  }
});
