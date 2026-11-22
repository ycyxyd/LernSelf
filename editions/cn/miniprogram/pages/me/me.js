const store = require('../../lib/store.js');
const content = require('../../lib/content.js');

const BREAK_EVERY = [0, 5, 8, 10, 15];
const BREAK_SECONDS = [15, 20, 30, 60];
const DAILY_MIN = [0, 20, 30, 40, 60, 90];
const DAILY_NEW = [5, 10, 15, 20];

Page({
  data: { profiles: [], currentId: '', week: [], unlocked: false, gate: null, gateInput: '', s: {},
    breakEvery: BREAK_EVERY, breakSeconds: BREAK_SECONDS, dailyMin: DAILY_MIN, dailyNew: DAILY_NEW,
    breakEveryNames: BREAK_EVERY.map((n) => (n ? '每 ' + n + ' 题' : '不提醒')),
    breakSecondsNames: BREAK_SECONDS.map((n) => n + ' 秒'),
    dailyMinNames: DAILY_MIN.map((n) => (n ? n + ' 分钟' : '不限制')),
    dailyNewNames: DAILY_NEW.map((n) => n + ' 个') },

  onShow() { this.refresh(); },

  refresh() {
    const id = store.currentId();
    const profiles = store.profiles().map((p) => Object.assign({}, p, { gradeName: content.gradeLabel(p.grade), initial: p.name.slice(0, 1),
      subjectNames: p.subjects.map((s) => content.subjects[s]).join('、') }));
    const st = id ? store.state(id) : null;
    const week = [];
    if (st) {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const k = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
        const v = st.days[k] || { q: 0, ok: 0, sec: 0 };
        week.push({ label: '日一二三四五六'[d.getDay()], q: v.q, h: Math.min(100, v.q * 4) });
      }
    }
    const cur = profiles.filter((p) => p.id === id)[0];
    this.setData({ profiles: profiles, currentId: id, week: week, s: this.settingsView(cur) });
  },

  settingsView(cur) {
    const s = store.settings();
    return {
      breakEveryIndex: Math.max(0, BREAK_EVERY.indexOf(s.breakEvery)),
      breakSecondsIndex: Math.max(0, BREAK_SECONDS.indexOf(s.breakSeconds)),
      dailyMinIndex: Math.max(0, DAILY_MIN.indexOf(s.dailyMinutes)),
      dailyNewIndex: Math.max(0, DAILY_NEW.indexOf(cur ? (cur.dailyNew || 10) : 10))
    };
  },

  use(e) { store.setCurrent(e.currentTarget.dataset.id); this.refresh(); },
  edit(e) { wx.navigateTo({ url: '/pages/profile/profile?id=' + e.currentTarget.dataset.id }); },
  add() { wx.navigateTo({ url: '/pages/profile/profile' }); },

  // 家长验证：一道两位数乘法，防止孩子自己改设置
  openGate() {
    const a = 11 + Math.floor(Math.random() * 8), b = 3 + Math.floor(Math.random() * 6);
    this.gateAnswer = String(a * b);
    this.setData({ gate: a + ' × ' + b + ' = ?', gateInput: '' });
  },
  gateTyped(e) { this.setData({ gateInput: e.detail.value }); },
  gateCheck() {
    if (this.data.gateInput.trim() === this.gateAnswer) this.setData({ unlocked: true, gate: null });
    else { wx.showToast({ title: '不对，请家长来回答', icon: 'none' }); this.openGate(); }
  },
  gateCancel() { this.setData({ gate: null }); },

  setBreakEvery(e) { store.saveSettings({ breakEvery: BREAK_EVERY[Number(e.detail.value)] }); this.refresh(); },
  setBreakSeconds(e) { store.saveSettings({ breakSeconds: BREAK_SECONDS[Number(e.detail.value)] }); this.refresh(); },
  setDailyMin(e) { store.saveSettings({ dailyMinutes: DAILY_MIN[Number(e.detail.value)] }); this.refresh(); },
  setDailyNew(e) {
    if (this.data.currentId) store.updateProfile(this.data.currentId, { dailyNew: DAILY_NEW[Number(e.detail.value)] });
    this.refresh();
  },

  removeCurrent() {
    const id = this.data.currentId;
    if (!id) return;
    wx.showModal({ title: '删除这个档案？', content: '这个孩子的学习记录会一起删除，不能恢复。', confirmColor: '#b42318',
      success: (r) => { if (r.confirm) { store.removeProfile(id); this.refresh(); } } });
  },
  clearAll() {
    wx.showModal({ title: '清除全部数据？', content: '所有档案、学习记录和设置都会删除，不能恢复。', confirmColor: '#b42318',
      success: (r) => { if (r.confirm) { store.clearAll(); this.setData({ unlocked: false }); this.refresh(); } } });
  },
  about() { wx.navigateTo({ url: '/pages/about/about' }); }
});
