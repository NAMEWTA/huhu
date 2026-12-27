#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const help = [
  'node check-knowledge.mjs --root 项目根 [--scope errors] [--scope subsystems/chat.md]',
  '范围相对 .agents/skills-hub/dev/notes/，可重复。省略时检查整个现役知识目录。',
  '只读，不联网。0 无结构错误（仍可能有待复核项），1 检查失败，2 参数错误。',
].join('\n');

function options(args) {
  const scopes = [];
  let root;
  for (let i = 0; i < args.length; i += 2) {
    const value = args[i + 1];
    if (!value || value.startsWith('--')) return;
    if (args[i] === '--root' && !root) root = value;
    else if (args[i] === '--scope') scopes.push(value);
    else return;
  }
  if (root) return { root, scopes: scopes.length ? scopes : ['.'] };
}

function within(parent, file) {
  const relative = path.relative(parent, file);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}

function local(base, value) {
  if (/^[\\/]|[:\x00-\x1f]/u.test(value) || value.includes('\\')) throw Error('仅支持用 / 分隔的相对路径');
  if (process.platform === 'win32' && value.split('/').some(part =>
    part !== '.' && part !== '..' && (/[. ]$/.test(part) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)))) {
    throw Error('拒绝设备或歧义路径');
  }
  return path.resolve(base, value);
}

// 逐层 lstat。即使最终落点在项目中，也不通过目录链接读取。
function inspect(root, file, optional = false) {
  if (!within(root, file)) throw Error('路径超出项目范围');
  let current = root;
  let stat;
  for (const part of path.relative(root, file).split(path.sep)) {
    current = path.join(current, part);
    stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) {
      if (optional) return;
      throw Error('目标不存在');
    }
    if (stat.isSymbolicLink()) throw Error('拒绝符号链接或目录联接');
    if (!stat.isDirectory() && !stat.isFile()) throw Error('目标不是普通文件或目录');
  }
  return stat;
}

function markdown(file) {
  const headings = new Set(), links = [], pointers = [];
  let title, fence, comment = false;
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/u, '').split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    if (fence) {
      if (fence.test(raw)) fence = null;
      continue;
    }
    const marker = !comment && /^ {0,3}(\x60{3,}|~{3,})/.exec(raw)?.[1];
    if (marker) {
      fence = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$');
      continue;
    }
    let line = raw;
    if (comment) {
      if (!line.includes('-->')) continue;
      line = line.slice(line.indexOf('-->') + 3);
      comment = false;
    }
    line = line.replace(/<!--.*?-->/g, '');
    if (line.includes('<!--')) {
      comment = true;
      line = line.slice(0, line.indexOf('<!--'));
    }
    const heading = /^ {0,3}(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const name = heading[2].trim().replace(/\s+#+$/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
      if (!title && heading[1] === '#') title = name.toLowerCase();
      const base = name.toLowerCase().replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').replace(/ /g, '-');
      let id = base;
      for (let n = 1; headings.has(id); n++) id = base + '-' + n;
      headings.add(id);
    }
    line = line.replace(/(\x60+)([^\x60]+?)\1/g, (_, ticks, value) => {
      if (/^(?:\.\/)?[^\s\[\]()]+\.md(?:#\S*)?$/i.test(value)) pointers.push(value);
      return '';
    });
    for (const m of line.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi)) headings.add(m[1]);
    for (const m of line.matchAll(/(?<!\\)\[[^\[\]]*\]\(\s*(?:<([^<>]+)>|((?:[^\s()<>]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)) {
      links.push({ url: m[1] ?? m[2], line: index + 1 });
    }
  }
  return { title, headings, links, pointers };
}

function resolveLink(file, url) {
  const [query, fragment = ''] = url.split(/#(.*)/s);
  const name = decodeURIComponent(query.split('?')[0]);
  return { target: name ? local(path.dirname(file), name) : file, anchor: decodeURIComponent(fragment) };
}

function check({ root, scopes }) {
  if (/^[/\\]{2}/.test(root)) throw Error('拒绝网络或设备路径');
  root = fs.realpathSync(root);
  if (!fs.statSync(root).isDirectory()) throw Error('项目根不是目录');
  const notes = path.join(root, '.agents/skills-hub/dev/notes');
  const retired = path.join(root, '.agents/skills-hub/dev/archive/notes');
  const display = file => path.relative(notes, file).split(path.sep).join('/') || '.';
  const files = new Set(), errors = new Set(), reviews = new Set(), titles = new Map();
  const cache = new Map(), lineCounts = new Map(), navigation = new Map();
  let external = 0, checked = 0;
  function read(file) {
    if (!cache.has(file)) cache.set(file, markdown(file));
    return cache.get(file);
  }
  function collect(file) {
    const stat = inspect(root, file);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
        if (child.isSymbolicLink()) errors.add(display(path.join(file, child.name)) + ' 拒绝符号链接或目录联接');
        else if (child.isDirectory() || /\.md$/i.test(child.name)) collect(path.join(file, child.name));
      }
    } else if (/\.md$/i.test(file)) files.add(file);
    else throw Error('范围须为目录或 Markdown 文件');
  }
  for (const scope of scopes) {
    try {
      const file = local(notes, scope);
      if (!within(notes, file)) throw Error('范围超出现役知识目录');
      collect(file);
    } catch (error) { errors.add(scope + ' ' + error.message); }
  }

  // 按选区向上核对入口，不递归扫描其他分类。代码样式的路径只用于识别导航。
  function destinations(dir) {
    if (navigation.has(dir)) return navigation.get(dir);
    const targets = new Set();
    for (const name of ['AGENTS.md', 'index.md']) {
      const file = path.join(dir, name);
      const stat = inspect(root, file, true);
      if (!stat) {
        if (name === 'AGENTS.md') errors.add(display(file) + ' 缺少本层导航');
        continue;
      }
      if (!stat.isFile()) throw Error(display(file) + ' 不是普通文件');
      const { links, pointers } = read(file);
      for (const url of [...links.map(link => link.url), ...pointers]) {
        try { targets.add(resolveLink(file, url).target); }
        catch { /* 只在所选正文中诊断具体链接。 */ }
      }
    }
    navigation.set(dir, targets);
    return targets;
  }

  function checkAnchor(file, anchor, location) {
    const range = /^L(\d+)(?:-L(\d+))?$/.exec(anchor);
    if (range) {
      if (!lineCounts.has(file)) {
        const text = fs.readFileSync(file, 'utf8');
        lineCounts.set(file, text.split('\n').length - Number(text.endsWith('\n')));
      }
      const start = Number(range[1]), end = Number(range[2] ?? range[1]);
      if (!start || start > end || end > lineCounts.get(file)) throw Error('行号越界或区间反向');
    } else if (/\.md$/i.test(file)) {
      if (!read(file).headings.has(anchor)) throw Error('未找到标题锚点');
    } else reviews.add(location + ' 请核对非行号锚点');
  }

  for (const file of files) {
    try {
      const doc = read(file);
      const isIndex = ['AGENTS.md', 'index.md'].includes(path.basename(file));
      if (!isIndex && doc.title) {
        const prior = titles.get(doc.title);
        if (prior) reviews.add(display(file) + ' 与 ' + display(prior) + ' 标题相同');
        else titles.set(doc.title, file);
      }
      const dir = path.dirname(file);
      const targets = destinations(dir);
      if (!isIndex && !targets.has(file)) reviews.add(display(file) + ' 本层索引未指向该主题');
      for (let child = dir; path.relative(notes, child); child = path.dirname(child)) {
        const parent = destinations(path.dirname(child));
        if (!parent.has(child) && !parent.has(path.join(child, 'AGENTS.md')) && !parent.has(path.join(child, 'index.md'))) {
          reviews.add(display(child) + ' 上层索引未指向该目录');
        }
      }
      for (const { url, line } of doc.links) {
        if (/^(?:https?:|mailto:)/i.test(url)) { external++; continue; }
        checked++;
        const location = display(file) + ':' + line + ' ' + url.split('?')[0];
        try {
          const { target, anchor } = resolveLink(file, url);
          const stat = inspect(root, target);
          if (stat.isDirectory() && (anchor || /\.md$/i.test(target))) throw Error('文档或锚点指向目录');
          if (anchor) checkAnchor(target, anchor, location);
          if (isIndex && within(retired, target)) reviews.add(location + ' 索引指向退役知识，请核对历史用途');
        } catch (error) { errors.add(location + ' ' + error.message); }
      }
    } catch (error) { errors.add(display(file) + ' ' + error.message); }
  }
  for (const issue of errors) console.error('错误 ' + issue);
  for (const issue of reviews) console.log('待复核 ' + issue);
  console.log('检查 ' + files.size + ' 份文档、' + checked + ' 条本地链接，跳过 ' + external + ' 条外部链接。' +
    errors.size + ' 项错误，' + reviews.size + ' 项待复核。未验证语义、符号身份或测试结果。');
  return errors.size ? 1 : 0;
}

const args = process.argv.slice(2);
const input = options(args);
if (args.length === 1 && args[0] === '--help') console.log(help);
else if (!input) { console.error(help); process.exitCode = 2; }
else {
  try { process.exitCode = check(input); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
