// 一道题：选择题点选项；数值题用数字键盘；简答题用输入框；开放题先看参考答案再自评
const KEYS = [['7', '8', '9', 'del'], ['4', '5', '6', '/'], ['1', '2', '3', '.'], ['-', '0', '；', '%']];

Component({
  properties: {
    q: { type: Object, value: null },
    // 判题结果：null 表示还没答；{correct, answer, explanation, reason, chosen}
    result: { type: Object, value: null }
  },
  data: { input: '', keys: KEYS, revealed: false },
  observers: {
    q: function () { this.setData({ input: '', revealed: false }); }
  },
  methods: {
    choose(e) {
      if (this.data.result) return;
      this.triggerEvent('answer', { text: e.currentTarget.dataset.key });
    },
    key(e) {
      if (this.data.result) return;
      const k = e.currentTarget.dataset.k;
      let v = this.data.input;
      if (k === 'del') v = v.slice(0, -1);
      else if (v.length < 24) v += k;
      this.setData({ input: v });
    },
    typed(e) { this.setData({ input: e.detail.value }); },
    submit() {
      if (this.data.result) return;
      const text = this.data.input.trim();
      if (!text) { wx.showToast({ title: '先写下答案', icon: 'none' }); return; }
      this.triggerEvent('answer', { text: text });
    },
    reveal() { this.setData({ revealed: true }); },
    selfJudge(e) {
      if (this.data.result) return;
      this.triggerEvent('answer', { self: e.currentTarget.dataset.ok === '1' });
    }
  }
});
