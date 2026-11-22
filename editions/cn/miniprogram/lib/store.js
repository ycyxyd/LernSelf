// 本地存储：所有数据只保存在这台手机的微信里，不上传
const mem = {};
const hasWx = typeof wx !== 'undefined' && wx.getStorageSync;

function get(key, dflt) {
  try {
    const v = hasWx ? wx.getStorageSync(key) : mem[key];
    return v === '' || v === undefined || v === null ? dflt : v;
  } catch (e) { return dflt; }
}
function set(key, value) {
  try { if (hasWx) wx.setStorageSync(key, value); else mem[key] = value; } catch (e) { /* 存储满了也不影响做题 */ }
}
function remove(key) {
  try { if (hasWx) wx.removeStorageSync(key); else delete mem[key]; } catch (e) { /* ignore */ }
}

const DEFAULT_SETTINGS = { breakEvery: 8, breakSeconds: 20, dailyMinutes: 40, parentAnswer: '' };

function settings() { return Object.assign({}, DEFAULT_SETTINGS, get('settings', {})); }
function saveSettings(s) { set('settings', Object.assign(settings(), s)); }

function profiles() { return get('profiles', []); }
function currentId() {
  const id = get('current', '');
  const list = profiles();
  return list.some(function (p) { return p.id === id; }) ? id : (list[0] ? list[0].id : '');
}
function current() {
  const id = currentId();
  return profiles().filter(function (p) { return p.id === id; })[0] || null;
}
function setCurrent(id) { set('current', id); }

function addProfile(p) {
  const list = profiles();
  const prof = Object.assign({ id: 'p' + Date.now().toString(36), created: Date.now(),
    subjects: ['math', 'chinese', 'english'], book: p.grade <= 6 ? 'primary' : (p.grade <= 9 ? 'zk' : 'gk'), dailyNew: 10 }, p);
  list.push(prof);
  set('profiles', list);
  setCurrent(prof.id);
  return prof;
}
function updateProfile(id, patch) {
  const list = profiles().map(function (p) { return p.id === id ? Object.assign({}, p, patch) : p; });
  set('profiles', list);
}
function removeProfile(id) {
  set('profiles', profiles().filter(function (p) { return p.id !== id; }));
  remove('st:' + id);
  if (get('current', '') === id) remove('current');
}

function emptyState() { return { mastery: {}, path: [], diag: {}, recent: [], vocab: {}, days: {}, sinceBreak: 0, lastBreak: 0 }; }
function state(id) { return Object.assign(emptyState(), get('st:' + (id || currentId()), {})); }
function saveState(st, id) { set('st:' + (id || currentId()), st); }

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

// 记一道题：今日统计 + 休息计数
function countAnswer(st, correct, seconds) {
  const k = today();
  const d = st.days[k] || { q: 0, ok: 0, sec: 0 };
  d.q += 1;
  d.ok += correct ? 1 : 0;
  d.sec += Math.min(Math.max(seconds || 0, 0), 300);
  st.days[k] = d;
  st.sinceBreak = (st.sinceBreak || 0) + 1;
  // 只保留最近 60 天
  const days = Object.keys(st.days);
  if (days.length > 60) days.slice(0, days.length - 60).forEach(function (x) { delete st.days[x]; });
}

function needsBreak(st) {
  const s = settings();
  return s.breakEvery > 0 && (st.sinceBreak || 0) >= s.breakEvery;
}
function tookBreak(st) { st.sinceBreak = 0; st.lastBreak = Date.now(); }

function todayStats(st) { return st.days[today()] || { q: 0, ok: 0, sec: 0 }; }

function clearAll() {
  profiles().forEach(function (p) { remove('st:' + p.id); });
  remove('profiles'); remove('current'); remove('settings');
}

module.exports = { get: get, set: set, settings: settings, saveSettings: saveSettings, profiles: profiles, current: current,
  currentId: currentId, setCurrent: setCurrent, addProfile: addProfile, updateProfile: updateProfile,
  removeProfile: removeProfile, state: state, saveState: saveState, countAnswer: countAnswer, needsBreak: needsBreak,
  tookBreak: tookBreak, todayStats: todayStats, clearAll: clearAll, today: today };
