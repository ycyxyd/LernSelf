const store = require('../../lib/store.js');
const vocab = require('../../lib/vocab.js');
const config = require('../../lib/config.js');

let audio = null;
function speak(word) {
  if (!config.tts) return;
  try {
    const plugin = requirePlugin('WechatSI');
    plugin.textToSpeech({
      lang: 'en_US', tts: true, content: word,
      success: (res) => {
        if (!audio) audio = wx.createInnerAudioContext();
        audio.src = res.filename;
        audio.play();
      }
    });
  } catch (e) { /* 插件没配置时不发音 */ }
}

Page({
  data: { ready: false, profile: null, books: [], book: 'primary', ov: null, stage: 'home', item: null, task: '',
    pos: 0, total: 0, picked: '', spellInput: '', hint: '', reveal: false, ok: null, doneCount: 0, tts: config.tts,
    rest: false, restSeconds: 20 },

  onShow() {
    const profile = store.current();
    this.setData({ profile: profile });
    if (!profile) return;
    if (this.data.stage === 'session') return;
    vocab.load().then(() => {
      const st = store.state();
      this.setData({ ready: true, books: vocab.books(), book: profile.book || 'primary',
        ov: vocab.overview(st.vocab, profile.book || 'primary'), restSeconds: store.settings().breakSeconds });
    });
  },

  pickBook(e) {
    const book = e.currentTarget.dataset.id;
    store.updateProfile(this.data.profile.id, { book: book });
    this.setData({ book: book, ov: vocab.overview(store.state().vocab, book) });
  },

  createProfile() { wx.navigateTo({ url: '/pages/profile/profile' }); },

  start() {
    const st = store.state();
    const sess = vocab.session(st.vocab, this.data.book, this.data.profile.dailyNew || 10);
    if (!sess.items.length) { wx.showToast({ title: '今天的单词都背完了', icon: 'none' }); return; }
    this.items = sess.items;
    this.setData({ stage: 'session', total: sess.items.length, pos: 0, doneCount: 0 });
    this.showItem(0);
  },

  showItem(i) {
    const item = this.items[i];
    this.taskIndex = 0;
    this.outcome = 'good';
    this.setData({ pos: i, item: {
      word: item.word.word, phonetic: item.word.phonetic, gloss: item.gloss, kind: item.kind, choices: item.choices,
      senses: item.word.senses.slice(0, 4).map((s) => s[0] + ' ' + s[1]),
      forms: Object.keys(item.word.forms || {}).map((k) => ({ k: { p: '复数', d: '过去式', i: '现在分词', '3': '三单', r: '比较级', t: '最高级' }[k] || k, v: item.word.forms[k] }))
    } });
    this.showTask();
  },

  showTask() {
    const task = this.items[this.data.pos].tasks[this.taskIndex];
    this.setData({ task: task, picked: '', spellInput: '', hint: '', reveal: false, ok: null });
    if (task === 'card') speak(this.data.item.word);
  },

  say() { speak(this.data.item.word); },

  pick(e) {
    if (this.data.ok !== null) return;
    const g = e.currentTarget.dataset.g;
    const ok = g === this.data.item.gloss;
    if (!ok) this.outcome = 'again';
    this.counted(ok);
    this.setData({ picked: g, ok: ok });
  },

  typed(e) { this.setData({ spellInput: e.detail.value }); },
  showHint() {
    const w = this.data.item.word;
    this.outcome = this.outcome === 'again' ? 'again' : 'hard';
    this.setData({ hint: w.slice(0, Math.max(1, Math.ceil(w.length / 3))) + '…' });
  },
  checkSpell() {
    if (this.data.ok !== null) return;
    const ok = this.data.spellInput.trim().toLowerCase() === this.data.item.word.toLowerCase();
    if (!ok) this.outcome = 'again';
    this.counted(ok);
    this.setData({ ok: ok, reveal: true });
    if (ok) speak(this.data.item.word);
  },

  counted(ok) {
    const st = store.state();
    store.countAnswer(st, ok, 8);
    store.saveState(st);
  },

  nextTask() {
    const tasks = this.items[this.data.pos].tasks;
    if (this.taskIndex + 1 < tasks.length) { this.taskIndex += 1; this.showTask(); return; }
    const st = store.state();
    const id = this.items[this.data.pos].word.id;
    st.vocab[id] = vocab.applyResult(st.vocab[id], id, this.outcome);
    store.saveState(st);
    this.setData({ doneCount: this.data.doneCount + 1 });
    if (store.needsBreak(st)) { this.setData({ rest: true }); return; }
    this.advance();
  },

  advance() {
    const i = this.data.pos + 1;
    if (i >= this.items.length) { this.finish(); return; }
    this.showItem(i);
  },

  restDone() {
    const st = store.state();
    store.tookBreak(st);
    store.saveState(st);
    this.setData({ rest: false });
    this.advance();
  },

  finish() {
    this.setData({ stage: 'home', ov: vocab.overview(store.state().vocab, this.data.book) });
    wx.showToast({ title: '今天的单词完成了', icon: 'success' });
  },

  quit() { this.setData({ stage: 'home', ov: vocab.overview(store.state().vocab, this.data.book) }); }
});
