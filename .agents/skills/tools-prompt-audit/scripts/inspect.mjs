import fs from 'node:fs';
import path from 'node:path';

const usage = 'node inspect.mjs --project <项目根> [--scope <文件或目录> ...] [--cwd <启动目录>]';
const help = usage + '\n范围和启动目录相对项目根，默认均为根。只读静态候选输出到标准输出（JSON）。\n退出码 0 完成，2 有缺口，1 参数或项目根错误。';
const excluded = /^(?:node_modules|vendor|materials|upstream-skills|dist|build|coverage|target|out|temp|tmp|venv|__pycache__|logs?|sessions?|transcripts?|history|archives?|changes|backups?|snapshots?|__snapshots__|runs|artifacts)$/i;
const privateName = /(?:^|[._-])(?:env|secrets?|credentials?|tokens?|passwords?|private|auth|cookies?|api[_-]?keys?|id_rsa|id_ed25519|pem|p12|pfx|key|log)(?:[._-]|$)/i;
const projectDot = /^\.(?:agents?|claude|codex|cursor|gemini|grok|github|gitlab|gitea|githooks|husky|circleci|gitlab-ci\.ya?ml|pre-commit-config\.ya?ml|editorconfig|eslintrc.*|prettierrc.*|cursorrules)$/i;

function omit(name) {
  return /[:\\\x00-\x1f]|[. ]$/.test(name) || excluded.test(name) || privateName.test(name) ||
    (name.startsWith('.') && !projectDot.test(name));
}

function nestedProject(directory) {
  return fs.lstatSync(path.join(directory, '.git'), { throwIfNoEntry: false }) !== undefined;
}

function kindOf(file) {
  const name = path.posix.basename(file);
  if (/^(?:AGENTS(?:\.override)?|CLAUDE(?:\.local)?|GEMINI|GROK|copilot-instructions)\.md$/i.test(name)) return 'instruction';
  if (name === 'SKILL.md') return 'skill';
  if (/(?:^|\/)\.(?:claude|cursor|grok|agents?|codex|gemini)\/(?:rules|policies)\/.+\.(?:mdc?|rules|toml)$/i.test(file)
    || /\.(?:instructions|prompt|agent)\.md$/i.test(name) || name === '.cursorrules') return 'rule';
  if (/(?:^|\/)\.(?:github|gitea)\/workflows\/[^/]+\.ya?ml$|(?:^|\/)(?:\.gitlab-ci\.ya?ml|\.circleci\/config\.yml|azure-pipelines\.yml|Jenkinsfile)$/.test(file)) return 'ci';
  if (/(?:^|\/)\.(?:githooks|husky)\/[^/]+$|(?:^|\/)\.pre-commit-config\.ya?ml$/.test(file)) return 'hook';
  if (/(?:^|\/)\.(?:agents?|claude|codex|cursor|gemini|grok)\/(?:settings(?:\.local)?|config|hooks)\.(?:json|toml)$/.test(file)
    || /(?:^|\/)agents\/openai\.yaml$/.test(file)) return 'config';
  if (/^(?:package\.json|Makefile|justfile|pyproject\.toml|Cargo\.toml|go\.mod|Taskfile\.ya?ml|deno\.json)$/.test(name)) return 'manifest';
  if (/\.(?:mdx?|rst|adoc)$/i.test(name)) return 'doc';
  if (/^(?:\.editorconfig|\.?(?:eslint|prettier|stylelint|ruff|biome|vitest|jest)(?:rc|\.).*|(?:check|lint|validate|verify|test)(?:[-_.].*)?)$/i.test(name)
    || /(?:^|\/)(?:scripts?|tests?)\/.+\.(?:[cm]?[jt]s|sh|py|ps1)$/.test(file)) return 'check';
}

function relative(root, absolute) {
  const rel = path.relative(root, absolute);
  if (path.isAbsolute(rel) || rel === '..' || rel.startsWith('..' + path.sep)) throw new Error();
  return rel.split(path.sep).join('/') || '.';
}

function options(args) {
  const values = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i], item = args[i + 1];
    if (!['--project', '--scope', '--cwd'].includes(flag) || !item || item.startsWith('--')
      || (values.has(flag) && flag !== '--scope')) throw new Error();
    if (!values.has(flag)) values.set(flag, []);
    values.get(flag).push(item);
  }
  const project = values.get('--project')?.[0];
  if (!project || /^[/\\]{2}/.test(project)) throw new Error();
  const root = path.resolve(project);
  if (!fs.lstatSync(root).isDirectory()) throw new Error();

  // 逐层检查。仅检查末端会通过中间的目录链接访问项目外文件。
  function checked(item, directory) {
    const file = relative(root, path.resolve(root, item));
    if (file === '.') return file;
    const parts = file.split('/');
    let current = root;
    for (const [i, name] of parts.entries()) {
      if (omit(name)) throw new Error();
      current = path.join(current, name);
      if (directory || i < parts.length - 1) {
        if (!fs.lstatSync(current).isDirectory() || nestedProject(current)) throw new Error();
      }
    }
    return file;
  }
  const cwd = checked(values.get('--cwd')?.[0] ?? '.', true);
  const scopes = [...new Set((values.get('--scope') ?? ['.']).map(item => checked(item, false)))];
  return { root, cwd, scopes };
}

function read(file, before) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const same = state => state.isFile() && state.nlink === 1 && state.ino === before.ino &&
      state.dev === before.dev && state.size === before.size && state.mtimeMs === before.mtimeMs;
    if (!same(fs.fstatSync(fd))) throw new Error();
    const data = Buffer.alloc(before.size);
    if (fs.readSync(fd, data) !== data.length || !same(fs.fstatSync(fd))) throw new Error();
    return new TextDecoder('utf8', { fatal: true }).decode(data);
  } finally {
    fs.closeSync(fd);
  }
}

function hint(entry, value) {
  (entry.hints ??= []).push(value);
}

const scriptName = /^[a-zA-Z][\w.:-]{0,63}$/;
function jsonHints(entry, text, custom, record) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
  if (entry.kind === 'manifest') {
    const scripts = data.scripts ?? {};
    if (typeof scripts !== 'object' || Array.isArray(scripts)) throw new Error();
    for (const [name, command] of Object.entries(scripts)) {
      if (typeof command !== 'string') throw new Error();
      if (!scriptName.test(name) || privateName.test(name)) continue;
      if (!record(entry, 'commands', { name })) return;
    }
  }
  if (/(?:^|\/)\.gemini\/settings\.json$/.test(entry.path) && data.context?.fileName !== undefined) {
    const names = [data.context.fileName].flat();
    if (!names.length || names.some(name => typeof name !== 'string' || !/^[^/\\:]+\.(?:md|mdx)$/i.test(name) || omit(name))) throw new Error();
    const dir = path.posix.dirname(path.posix.dirname(entry.path));
    custom.push({ dir, names: new Set(names) });
    hint(entry, 'gemini:context.fileName');
  }
}

function textHints(entry, text, paths, scripts, record) {
  const claude = /(?:^|\/)CLAUDE(?:\.local)?\.md$/i.test(entry.path) || entry.aliases.some(file => /(?:^|\/)CLAUDE\.md$/i.test(file));
  const lines = text.split(/\r?\n/);
  let fence;
  let header = lines[0] === '---';
  for (const [index, row] of lines.entries()) {
    const line = index + 1;
    if (index > 0 && row === '---') header = false;
    if (header) {
      const field = row.match(/^(paths|globs|alwaysApply|applyTo|excludeAgent|trigger)\s*:/)?.[1];
      if (field && !record(entry, 'hints', field + '@' + line)) return;
    }
    const marker = row.match(/^\s*(\x60{3,}|~{3,})/)?.[1];
    if (marker) fence = fence ? (marker.startsWith(fence) ? undefined : fence) : marker;
    for (const match of row.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run(?:-script)?\s+([\w.:-]+)|(test|start|stop|restart))\b/g)) {
      const name = match[1] ?? match[2];
      // 未在清单中找到的自定义名称可能含有敏感数据，只给行号。
      if (!record(entry, 'commands', match[2] || scripts.has(name) ? { name, line } : { line })) return;
    }
    if (fence) continue;
    const prose = row.replace(/\x60[^\x60]*\x60/g, '');
    for (const match of prose.matchAll(/\]\(([^()\s]+)\)|(?:^|\s)@([^\s\x60]+)/g)) {
      if (match[2] && !claude) continue;
      const raw = (match[1] ?? match[2]).split('#')[0];
      if (!raw) continue;
      const reference = { line, kind: match[2] ? 'import' : 'link' };
      // 引用仅查询已盘点的路径。绝不依照被审文本打开文件。
      const target = path.posix.join(path.posix.dirname(entry.path), raw);
      if (!/^[/~]|[:\\?]/.test(raw) && paths.has(target)) reference.target = target;
      else reference.status = 'unresolved';
      if (!record(entry, 'references', reference)) return;
    }
  }
}

function inTree(file, dir) {
  return dir === '.' || file === dir || file.startsWith(dir + '/');
}

function inspect({ root, cwd, scopes }) {
  const files = [], skipped = [], links = [], custom = [];
  const paths = new Map(), visited = new Set(), texts = new Map();
  const skip = (file, reason) => skipped.push({ path: file, reason });
  let remaining = 32 * 1024 * 1024;
  let exhausted = false;
  let clues = 0;

  function record(entry, field, value) {
    if (clues >= 10000) {
      skip(entry.path, '已达 10000 条文本线索上限，请缩小范围');
      return false;
    }
    (entry[field] ??= []).push(value);
    clues++;
    return true;
  }

  function visit(file, depth) {
    if (visited.has(file)) return;
    if (visited.size >= 50000 || depth > 48) {
      exhausted = visited.size >= 50000;
      return skip(file, '超过盘点上限，请缩小范围');
    }
    visited.add(file);
    const full = path.join(root, file);
    try {
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) {
        const target = path.resolve(path.dirname(full), fs.readlinkSync(full));
        links.push({ file, target: relative(root, target) });
        return;
      }
      if (stat.isDirectory()) {
        if (file !== '.' && nestedProject(full)) return skip(file, '嵌套仓库，请另指定项目根');
        for (const name of fs.readdirSync(full).sort()) {
          if (exhausted) return;
          if (omit(name)) continue;
          visit(path.posix.join(file, name), depth + 1);
        }
        return;
      }
      if (!stat.isFile() || stat.nlink !== 1) return skip(file, '特殊文件或硬链接');
      const kind = kindOf(file);
      if (!kind) {
        if (scopes.includes(file)) skip(file, '未识别的文件类型');
        return;
      }
      const entry = { path: file, kind, bytes: stat.size, aliases: [] };
      files.push(entry);
      paths.set(file, entry);
      if (['hook', 'check'].includes(kind) || (kind === 'config' && (!file.endsWith('.json') || file.endsWith('.local.json'))) ||
        (kind === 'manifest' && path.posix.basename(file) !== 'package.json')) {
        hint(entry, 'metadata-only');
        return;
      }
      if (stat.size > Math.min(remaining, 1024 * 1024)) return skip(file, '超过读取上限');
      remaining -= stat.size;
      const text = read(full, stat);
      if (file.endsWith('.json')) {
        try {
          jsonHints(entry, text, custom, record);
        } catch {
          skip(file, '无法解析 JSON 或配置字段');
        }
      } else {
        texts.set(entry, text);
      }
    } catch {
      skip(file, '越界链接、读取失败或文件有变化');
    }
  }

  for (const scope of scopes) {
    if (!exhausted) visit(scope, 0);
  }

  // 仅为已知原件补充访问路径。目录只接受同名技能的兼容入口，不递归追踪链接。
  const groups = Map.groupBy(files, item => item.path.match(/^((?:.*\/)?\.agents\/skills\/[^/]+)\//)?.[1]);
  for (const { file, target } of links) {
    const skill = file.match(/^((?:.*\/)?)\.claude\/skills\/([^/]+)$/);
    const original = paths.get(target);
    const aliases = skill && target === skill[1] + '.agents/skills/' + skill[2]
      ? groups.get(target) ?? [] : original?.path === target ? [original] : [];
    if (!aliases.length) skip(file, '目标未盘点、循环或无法确认的链接');
    for (const entry of aliases) {
      const alias = file + entry.path.slice(target.length);
      paths.set(alias, entry);
      entry.aliases.push(alias);
    }
  }
  for (const [file, entry] of paths) {
    const name = path.posix.basename(file);
    const dir = path.posix.dirname(file);
    if (custom.some(rule => inTree(file, rule.dir) && rule.names.has(name))) {
      entry.kind = 'instruction';
      hint(entry, 'gemini:custom-candidate');
    }
    if (name === 'AGENTS.md' || name === 'AGENTS.override.md') {
      const override = paths.get(path.posix.join(dir, 'AGENTS.override.md'));
      if (!inTree(cwd, dir)) hint(entry, 'codex:outside-cwd-chain');
      else if (name === 'AGENTS.md' && override?.bytes) hint(entry, 'codex:possible-override');
      else hint(entry, 'codex:chain-candidate');
    }
    if (/(?:^|\/)\.(?:claude|cursor)\/rules\/[^/]+\.md$/.test(file)) hint(entry, 'grok:possibly-unscoped');
  }
  const scripts = new Set(files.flatMap(entry => entry.commands?.map(command => command.name) ?? []));
  for (const [entry, text] of texts) textHints(entry, text, paths, scripts, record);
  return { mode: 'static', cwd, scopes, complete: !skipped.length, files, skipped };
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log(help);
} else {
  try {
    const result = inspect(options(args));
    console.log(JSON.stringify(result));
    process.exitCode = result.complete ? 0 : 2;
  } catch {
    console.error('请检查参数、项目根、启动目录和范围。仅允许项目内的非敏感路径，父目录不能经过链接。\n' + usage);
    process.exitCode = 1;
  }
}
