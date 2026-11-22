// 极简 WXML 预览：把小程序页面渲染成 HTML 截图看效果（只用于自查，不是完整实现）
const fs = require('fs'); const path = require('path');
const ROOT = process.env.MP_ROOT;
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: '#root', attrs: {}, children: [] }; const stack = [root];
  const re = /<\/?([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    if (m[4] !== undefined) { if (m[4].trim()) stack[stack.length - 1].children.push({ text: m[4] }); continue; }
    if (m[0].startsWith('</')) { stack.pop(); continue; }
    const attrs = {}; const ar = /([\w:.-]+)(?:=("[^"]*"|'[^']*'))?/g; let a;
    while ((a = ar.exec(m[2]))) attrs[a[1]] = a[2] ? a[2].slice(1, -1) : true;
    const node = { tag: m[1], attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!m[3]) stack.push(node);
  }
  return root;
}
function ev(expr, scope) { try { return Function('s', 'with(s){return (' + expr + ')}')(scope); } catch (e) { return undefined; } }
function interp(str, scope) {
  if (typeof str !== 'string') return str;
  const whole = /^\s*{{([\s\S]+)}}\s*$/.exec(str);
  if (whole && str.indexOf('}}') === str.lastIndexOf('}}')) return ev(whole[1], scope);
  return str.replace(/{{([\s\S]+?)}}/g, (_, e) => { const v = ev(e, scope); return v === undefined || v === null ? '' : v; });
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const MAP = { view: 'div', text: 'span', button: 'button', image: 'img', input: 'input', picker: 'div', block: '' };
const comps = {};
function renderChildren(children, scope) {
  let out = ''; let chainDone = false;
  for (const c of children) {
    if (c.text !== undefined) { out += esc(interp(c.text, scope)); continue; }
    const a = c.attrs;
    if ('wx:for' in a) { out += renderFor(c, scope); chainDone = false; continue; }
    if ('wx:if' in a) { chainDone = !!interp(a['wx:if'], scope); if (!chainDone) continue; }
    else if ('wx:elif' in a) { if (chainDone) continue; chainDone = !!interp(a['wx:elif'], scope); if (!chainDone) continue; }
    else if ('wx:else' in a) { if (chainDone) continue; chainDone = true; }
    out += renderNode(c, scope);
  }
  return out;
}
function renderFor(c, scope) {
  const list = interp(c.attrs['wx:for'], scope) || [];
  const itemName = c.attrs['wx:for-item'] || 'item', idxName = c.attrs['wx:for-index'] || 'index';
  const copy = Object.assign({}, c, { attrs: Object.assign({}, c.attrs) }); delete copy.attrs['wx:for'];
  return (Array.isArray(list) ? list : []).map((it, i) => renderChildren([copy], Object.assign({}, scope, { [itemName]: it, [idxName]: i }))).join('');
}
function renderNode(c, scope) {
  if (c.tag.startsWith('ls-')) {
    const name = c.tag.slice(3); const comp = comps[name];
    const props = {}; Object.keys(c.attrs).forEach((k) => { if (!k.startsWith('bind')) props[k] = interp(c.attrs[k], scope); });
    return '<div class="comp-' + name + '">' + renderChildren(comp.tree.children, Object.assign({}, comp.data, props)) + '</div>';
  }
  const tag = MAP[c.tag] === undefined ? 'div' : MAP[c.tag];
  const inner = renderChildren(c.children, scope);
  if (!tag) return inner;
  let attrs = '';
  if (c.attrs.class) attrs += ' class="' + esc(interp(c.attrs.class, scope)) + '"';
  if (c.attrs.style) attrs += ' style="' + esc(String(interp(c.attrs.style, scope)).replace(/(\d+(?:\.\d+)?)rpx/g, (_, n) => n / 2 + 'px')) + '"';
  if (tag === 'img') attrs += ' src="' + esc(interp(c.attrs.src, scope) || '') + '"';
  if (tag === 'input') attrs += ' value="' + esc(interp(c.attrs.value, scope) || '') + '" placeholder="' + esc(c.attrs.placeholder || '') + '"';
  if (c.attrs.disabled && interp(c.attrs.disabled, scope)) attrs += ' disabled';
  return tag === 'img' || tag === 'input' ? '<' + tag + attrs + '>' : '<' + tag + attrs + '>' + inner + '</' + tag + '>';
}
function css(file) { return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/(\d+(?:\.\d+)?)rpx/g, (_, n) => n / 2 + 'px').replace(/\bpage\s*{/g, 'body {') : ''; }
function loadComp(name, data) { comps[name] = { tree: parse(fs.readFileSync(path.join(ROOT, 'components', name, name + '.wxml'), 'utf8')), data }; }
loadComp('question', { input: '', keys: [['7', '8', '9', 'del'], ['4', '5', '6', '/'], ['1', '2', '3', '.'], ['-', '0', '；', '%']], revealed: false });
loadComp('rest', { left: 12, tip: '看看窗外远处的东西，数到 20。' });
function html(page, data, tab) {
  const tree = parse(fs.readFileSync(path.join(ROOT, 'pages', page, page + '.wxml'), 'utf8'));
  const body = renderChildren(tree.children, data);
  const style = css(path.join(ROOT, 'app.wxss')) + css(path.join(ROOT, 'pages', page, page + '.wxss')) +
    css(path.join(ROOT, 'components/question/question.wxss')) + css(path.join(ROOT, 'components/rest/rest.wxss'));
  const tabs = tab ? '<div class="tabbar">' + ['今日', '课程', '单词', '我的'].map((t) => '<span class="' + (t === tab ? 'on' : '') + '">' + t + '</span>').join('') + '</div>' : '';
  return '<!doctype html><meta charset="utf-8"><style>' + style + `
    body{margin:0;padding-top:44px;padding-bottom:${tab ? 56 : 0}px} button{border:0;font:inherit} input{box-sizing:border-box;width:100%;font:inherit}
    .navbar{position:fixed;top:0;left:0;right:0;height:44px;background:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;z-index:200}
    .tabbar{position:fixed;bottom:0;left:0;right:0;height:56px;background:#fff;display:flex;justify-content:space-around;align-items:center;color:#6b7488;font-size:12px;border-top:1px solid #eee}
    .tabbar .on{color:#1e44b8;font-weight:600} img{display:block}
  </style><div class="navbar">${data.__title || ''}</div>` + body + tabs;
}
module.exports = { html };
