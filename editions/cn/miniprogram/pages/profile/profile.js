const store = require('../../lib/store.js');
const content = require('../../lib/content.js');
const config = require('../../lib/config.js');

function subjectOptions(grade, chosen) {
  return Object.keys(content.subjects)
    .filter((s) => content.grades(s).some((g) => g <= Math.max(grade, 3) + 1))
    .map((s) => ({ id: s, name: content.subjects[s], on: chosen.indexOf(s) >= 0 }));
}

Page({
  data: { id: '', name: '', gradeIndex: 2, grades: config.gradeOptions, avatar: 0, avatars: [0, 1, 2, 3, 4, 5], subjects: [] },

  onLoad(q) {
    const p = q.id ? store.profiles().filter((x) => x.id === q.id)[0] : null;
    const grade = p ? p.grade : 3;
    const chosen = p ? p.subjects : (grade >= 8 ? ['math', 'chinese', 'english', 'physics'] : ['math', 'chinese', 'english']);
    this.setData({ id: p ? p.id : '', name: p ? p.name : '', gradeIndex: grade - 1, avatar: p ? p.avatar : 0,
      subjects: subjectOptions(grade, chosen) });
    wx.setNavigationBarTitle({ title: p ? '修改档案' : '新建档案' });
  },

  typed(e) { this.setData({ name: e.detail.value }); },
  pickGrade(e) {
    const gi = Number(e.detail.value);
    const chosen = this.data.subjects.filter((s) => s.on).map((s) => s.id);
    this.setData({ gradeIndex: gi, subjects: subjectOptions(gi + 1, chosen) });
  },
  pickAvatar(e) { this.setData({ avatar: Number(e.currentTarget.dataset.i) }); },
  toggle(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ subjects: this.data.subjects.map((s) => (s.id === id ? Object.assign({}, s, { on: !s.on }) : s)) });
  },

  save() {
    const name = this.data.name.trim();
    if (!name) { wx.showToast({ title: '请填写昵称', icon: 'none' }); return; }
    const subjects = this.data.subjects.filter((s) => s.on).map((s) => s.id);
    if (!subjects.length) { wx.showToast({ title: '至少选一个科目', icon: 'none' }); return; }
    const grade = this.data.gradeIndex + 1;
    const patch = { name: name.slice(0, 8), grade: grade, avatar: this.data.avatar, subjects: subjects };
    if (this.data.id) store.updateProfile(this.data.id, patch);
    else store.addProfile(patch);
    wx.switchTab({ url: '/pages/index/index' });
  }
});
