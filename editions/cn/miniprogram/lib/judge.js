// 判题（从服务器 judge.py 移植，中文版）
// choice 选择题；numeric 数值题（整数、小数、分数、百分数，多个数用逗号或分号）；short 简答；self 自评

function nfkc(s) { return String(s || '').normalize ? String(s || '').normalize('NFKC') : String(s || ''); }

const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const NUM = /^([+-]?)(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?(%?)$/;
const TRAIL_UNIT = /([\d.])\s*[a-zA-Zμ°℃Ω][a-zA-Z0-9μ°℃Ω·/²³⁻]*$/;

// 用分数表示，避免浮点误差：{n, d} 都是数字（足够题目范围）
function frac(n, d) { return { n: n, d: d }; }
function val(f) { return f.n / f.d; }

function decToFrac(s) {
  const i = s.indexOf('.');
  if (i < 0) return frac(Number(s), 1);
  const places = s.length - i - 1;
  return frac(Number(s.replace('.', '')), Math.pow(10, places));
}

function parseNumber(token, percentOk) {
  if (percentOk === undefined) percentOk = true;
  let t = nfkc(token).trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, function (c) { return SUPER[c]; });
  t = t.replace(/−/g, '-').replace(/\s+/g, '');
  t = t.replace(TRAIL_UNIT, '$1');
  const m = NUM.exec(t);
  if (!m) return null;
  let v = decToFrac(m[2]);
  if (m[3] !== undefined) {
    const den = decToFrac(m[3]);
    if (den.n === 0) return null;
    v = frac(v.n * den.d, v.d * den.n);
  }
  if (m[1] === '-') v = frac(-v.n, v.d);
  if (m[4]) {
    if (!percentOk) return null;
    v = frac(v.n, v.d * 100);
  }
  return v;
}

function close(a, b) {
  const x = val(a), y = val(b);
  if (a.n * b.d === b.n * a.d) return true;
  const tol = Math.max(Math.abs(y) / 1000, 1e-6);
  return Math.abs(x - y) <= tol;
}

function refNumbers(text) {
  const parts = nfkc(text).split(/[,，、;；]+/).filter(function (p) { return p.trim(); });
  if (!parts.length) return null;
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const v = parseNumber(parts[i]);
    if (!v) return null;
    out.push(v);
  }
  return out;
}

const STRONG_SEP = /[;；、]+|…+|\.{3,}|\s+(?:和|余)\s+|余/;
const THOUSANDS = /^\s*[+-]?[1-9]\d{0,2}(?:,\d{3})+\s*$/;

function childNumbers(text, expected) {
  const t = nfkc(text).trim();
  let parts = t.split(STRONG_SEP).filter(function (p) { return p && p.trim(); });
  if (parts.length === 1 && expected > 1 && /[,，]/.test(parts[0])) {
    parts = parts[0].split(/[,，]+/).filter(function (p) { return p.trim(); });
  }
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i].trim();
    if (THOUSANDS.test(p)) p = p.replace(/,/g, '');
    const sub = /[,，]/.test(p) ? p.split(/[,，]+/).filter(function (x) { return x.trim(); }) : [p];
    for (let j = 0; j < sub.length; j++) {
      const v = parseNumber(sub[j]);
      if (!v) return null;
      out.push(v);
    }
  }
  return out.length ? out : null;
}

function normalizeText(s) {
  return nfkc(s).replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '')
    .replace(/[。.!！]+$/, '').toLowerCase();
}

function match(q, got, ref) {
  if (q.unordered) {
    const rest = ref.slice();
    return got.every(function (g) {
      const i = rest.findIndex(function (r) { return close(g, r); });
      if (i < 0) return false;
      rest.splice(i, 1);
      return true;
    });
  }
  return got.every(function (g, i) { return close(g, ref[i]); });
}

function judgeShort(q, text) {
  const got = normalizeText(text);
  if (!got) return { correct: false, reason: '请写下你的答案' };
  const refs = [q.answer].concat(q.accept || []).map(normalizeText);
  return { correct: refs.indexOf(got) >= 0, reason: '' };
}

function judgeNumeric(q, text) {
  if (q.percent) {
    const r = parseNumber(q.answer);
    const raw = nfkc(text).trim().replace(/%$/, '').trim();
    const g = childNumbers(raw, 1);
    if (!r || !g || g.length !== 1) return { correct: false, reason: '请填一个数' };
    return { correct: close(g[0], r), reason: '' };
  }
  const ref = refNumbers(q.answer);
  if (!ref) return judgeShort(q, text);
  const got = childNumbers(text, ref.length);
  if (!got) return { correct: false, reason: '请只填数字（分数写成 3/8 的样子）' };
  if (got.length !== ref.length) return { correct: false, reason: ref.length > 1 ? '需要填 ' + ref.length + ' 个数' : '只需要填一个数' };
  return { correct: match(q, got, ref), reason: '' };
}

function judge(q, text) {
  if (q.type === 'self') return { correct: null, reason: '对照参考答案，自己判断对不对' };
  if (q.type === 'choice') {
    const key = normalizeText(text).toUpperCase();
    if (!key) return { correct: false, reason: '请选一个答案' };
    return { correct: key[0] === String(q.answer).trim().toUpperCase(), reason: '' };
  }
  if (q.type === 'numeric') return judgeNumeric(q, text);
  return judgeShort(q, text);
}

module.exports = { judge: judge, parseNumber: parseNumber };
