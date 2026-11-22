// 静态检查（不需要微信开发者工具）：node test/static.test.js
// 页面和组件文件齐全、WXML 标签配对、事件处理函数存在、JSON 合法、JS 语法正确、包体积不超限
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const err = (m) => errors.push(m);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const app = JSON.parse(read('app.json'));
const units = [];
app.pages.forEach((p) => units.push({ base: p, kind: 'page' }));
app.subpackages.forEach((s) => s.pages.forEach((p) => units.push({ base: s.root + '/' + p, kind: 'page' })));
Object.values(app.usingComponents || {}).forEach((c) => units.push({ base: c.replace(/^\//, ''), kind: 'component' }));
app.tabBar.list.forEach((t) => [t.iconPath, t.selectedIconPath].forEach((i) => { if (!exists(i)) err('missing icon ' + i); }));



function checkWxml(file, handlers) {
  const src = read(file).replace(/<!--[\s\S]*?-->/g, '');
  const stack = [];
  const tagRe = /<\/?([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(src))) {
    const [all, name, attrs, selfClose] = m;
    if (all.startsWith('</')) {
      const top = stack.pop();
      if (top !== name) err(`${file}: </${name}> closes <${top}>`);
      continue;
    }
    const attrRe = /([\w:.-]+)(?:=("[^"]*"|'[^']*'))?/g;
    let a;
    while ((a = attrRe.exec(attrs))) {
      const key = a[1], val = (a[2] || '').slice(1, -1);
      if (/^(bind|catch)(:|\w)/.test(key) && !val.includes('{{')) {
        if (!handlers.has(val)) err(`${file}: handler "${val}" (${key}) not defined`);
      }
      if ((val.match(/{{/g) || []).length !== (val.match(/}}/g) || []).length) err(`${file}: unbalanced {{ }} in ${key}`);
      if (/^(bind|catch|wx:|class|style|data-|value|src|placeholder|disabled|range)/.test(key) && a[2] === undefined
          && !/^(wx:else)$/.test(key)) err(`${file}: attribute ${key} has no value`);
    }
    if (!selfClose) stack.push(name);
  }
  if (stack.length) err(`${file}: unclosed ${stack.join(', ')}`);
  const text = src.replace(tagRe, '');
  if ((text.match(/{{/g) || []).length !== (text.match(/}}/g) || []).length) err(`${file}: unbalanced {{ }} in text`);
}

function handlersOf(js) {
  const out = new Set();
  const re = /^\s{2,6}(\w+)\s*(?:\([^)]*\)\s*\{|:\s*function)/gm;
  let m;
  while ((m = re.exec(js))) out.add(m[1]);
  return out;
}

units.forEach((u) => {
  ['.js', '.json', '.wxml', '.wxss'].forEach((ext) => { if (!exists(u.base + ext)) err('missing ' + u.base + ext); });
  if (!exists(u.base + '.js')) return;
  const js = read(u.base + '.js');
  try { JSON.parse(read(u.base + '.json')); } catch (e) { err('bad json ' + u.base + '.json'); }
  if (u.kind === 'page' && !/\bPage\(/.test(js)) err(u.base + '.js has no Page()');
  if (u.kind === 'component' && !/\bComponent\(/.test(js)) err(u.base + '.js has no Component()');
  checkWxml(u.base + '.wxml', handlersOf(js));
});

// 页面里用到的组件标签都要在 usingComponents 里
const comps = new Set(Object.keys(app.usingComponents || {}));
units.forEach((u) => {
  if (!exists(u.base + '.wxml')) return;
  (read(u.base + '.wxml').match(/<(ls-[\w-]+)/g) || []).forEach((t) => { if (!comps.has(t.slice(1))) err(`${u.base}: unknown component ${t}`); });
});

// JS 语法
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? (d.name === 'node_modules' ? [] : walk(p)) : [p];
  });
}
const files = walk(ROOT);
files.filter((f) => f.endsWith('.js')).forEach((f) => {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { err('syntax ' + path.relative(ROOT, f) + ': ' + e.stderr); }
});
files.filter((f) => f.endsWith('.json')).forEach((f) => { try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err('bad json ' + f); } });

// 包体积：主包和每个分包都要小于 2 MB，总共小于 20 MB
const sizes = {};
files.forEach((f) => {
  const rel = path.relative(ROOT, f);
  if (rel.startsWith('test') || rel === 'README.md') return;
  const pkg = rel.startsWith('pkg_') ? rel.split(path.sep)[0] : 'main';
  sizes[pkg] = (sizes[pkg] || 0) + fs.statSync(f).size;
});
let total = 0;
Object.entries(sizes).forEach(([k, v]) => {
  total += v;
  console.log(`${k.padEnd(12)} ${(v / 1024).toFixed(0).padStart(6)} KB`);
  if (v > 2 * 1024 * 1024) err(`${k} is larger than 2 MB`);
});
if (total > 20 * 1024 * 1024) err('total size larger than 20 MB');

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`static checks ok (${units.length} pages/components)`);
