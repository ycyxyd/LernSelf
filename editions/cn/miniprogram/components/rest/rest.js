// “休息一下”：每做几道题弹出，倒计时结束后才能继续。没有广告
const TIPS = [
  '看看窗外远处的东西，数到 20。',
  '闭上眼睛，慢慢眨眼 10 次。',
  '站起来，伸个懒腰，转转脖子。',
  '喝几口水，坐直身体。',
  '双手搓热，轻轻捂住眼睛。'
];

Component({
  properties: {
    show: { type: Boolean, value: false },
    seconds: { type: Number, value: 20 }
  },
  data: { left: 0, tip: '' },
  observers: {
    show: function (v) { if (v) this.start(); else this.stop(); }
  },
  lifetimes: {
    detached() { this.stop(); }
  },
  methods: {
    start() {
      this.stop();
      this.setData({ left: this.data.seconds, tip: TIPS[Math.floor(Math.random() * TIPS.length)] });
      this.timer = setInterval(() => {
        const left = this.data.left - 1;
        this.setData({ left: Math.max(left, 0) });
        if (left <= 0) this.stop();
      }, 1000);
    },
    stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } },
    done() {
      if (this.data.left > 0) return;
      this.triggerEvent('done');
    },
    noop() {}
  }
});
