// 静态自检脚本：node scripts/check.js [项目根目录]
// 不依赖任何第三方包；任一规则失败退出码为 1。
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', '.kiro', 'test', 'scripts', 'toolbox-hub-work']);
// 规则 5/6/7/10 只扫源码：排除 README、.kiro、test
const SOURCE_EXT = new Set(['.js', '.json', '.wxml', '.wxss', '.wxs']);
const MODEL_WHITELIST = new Set(['hy4-flash', 'hy4', 'deepseek-v4.1-flash', 'deepseek-v4.1-flash-1017', 'hy-image-v3.5-preview']);
// 自定义组件上允许直接绑定的原生事件
const NATIVE_EVENTS = new Set(['tap', 'longpress', 'longtap', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'transitionend', 'animationstart', 'animationiteration', 'animationend']);

const SECRET_PATTERNS = [
  /AppSecret/i,
  /secret/i,
  /api[_-]?key/i,
  /access_token/i,
  /sk-[A-Za-z0-9]{16,}/,
  /password\s*[:=]\s*['"][^'"]+/i,
  /Bearer\s+[A-Za-z0-9]/
];
const FAKE_DATA_PATTERNS = [
  { name: '手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/ },
  { name: '身份证号', re: /(?<!\d)\d{17}[\dXx](?!\d)/ },
  { name: '邮箱', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/ }
];

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function exists(file) {
  return fs.existsSync(file);
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function walk(dir, out = [], skip = SKIP_DIRS) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (!skip.has(name)) walk(full, out, skip);
    } else {
      out.push(full);
    }
  }
  return out;
}

function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i += 1) if (text.charCodeAt(i) === 10) n += 1;
  return n;
}

// 解析 wxml 的标签与属性，返回 [{tag, attrs:[{name,value,index}], index}]
function parseWxml(text) {
  const tags = [];
  const tagRe = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m;
  while ((m = tagRe.exec(text))) {
    const attrs = [];
    const attrRe = /([\w:.-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'))?/g;
    const body = m[2];
    const bodyStart = m.index + 1 + m[1].length;
    let a;
    while ((a = attrRe.exec(body))) {
      attrs.push({ name: a[1], value: a[3] !== undefined ? a[3] : a[4], index: bodyStart + a.index });
    }
    tags.push({ tag: m[1], attrs, index: m.index });
  }
  return tags;
}

const EVENT_ATTR = /^(capture-bind|capture-catch|mut-bind|bind|catch)(:?)([\w-]+)$/;

function parseEvent(attr) {
  const m = EVENT_ATTR.exec(attr.name);
  return m ? { kind: m[1], event: m[3], handler: attr.value } : null;
}

// 文件里是否定义了名为 name 的方法或属性（对象方法、name: 、async name()）
function definesMember(jsText, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[\\s,{])(async\\s+)?' + esc + '\\s*[(:]', 'm').test(jsText);
}

function triggeredEvents(jsText) {
  const set = new Set();
  const re = /triggerEvent\(\s*['"]([\w-]+)['"]/g;
  let m;
  while ((m = re.exec(jsText))) set.add(m[1]);
  return set;
}

function resolveComponent(root, fromFile, ref) {
  return ref.startsWith('/') ? path.join(root, ref) : path.resolve(path.dirname(fromFile), ref);
}

function readJson(file) {
  try {
    return { ok: true, data: JSON.parse(read(file)) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function isSourceFile(root, file) {
  const r = rel(root, file);
  return SOURCE_EXT.has(path.extname(file)) && path.basename(file) !== 'package-lock.json' && !r.startsWith('cloudfunctions/');
}

function sourceFiles(root) {
  return walk(root).filter((f) => isSourceFile(root, f));
}

// 把嵌套对象展开成 {'a.b': 值}；数组按索引展开
function flatten(obj, prefix = '', out = {}) {
  if (obj !== null && typeof obj === 'object') {
    Object.keys(obj).forEach((k) => {
      const key = prefix ? `${prefix}.${k}` : k;
      if (Array.isArray(obj)) flatten(obj[k], key, out);
      else if (obj[k] !== null && typeof obj[k] === 'object') flatten(obj[k], key, out);
      else out[key] = obj[k];
    });
  } else {
    out[prefix] = obj;
  }
  return out;
}

// 每条规则返回 {id, name, errors: string[], count}
function runChecks(root) {
  const results = [];
  const add = (id, name, count, errors) => results.push({ id, name, count, errors });

  const appPath = path.join(root, 'app.json');
  const appRes = exists(appPath) ? readJson(appPath) : { ok: false, error: '缺少 app.json' };
  if (!appRes.ok) {
    add(1, 'app.json 可解析', 0, ['app.json 无法读取：' + appRes.error]);
    return results;
  }
  const app = appRes.data;
  const pages = app.pages || [];

  // 规则 1：页面 4 文件、usingComponents 路径存在、JSON 可解析
  {
    const errors = [];
    let count = 0;
    for (const p of pages) {
      for (const ext of ['js', 'json', 'wxml', 'wxss']) {
        count += 1;
        if (!exists(path.join(root, p + '.' + ext))) errors.push(`${p}.${ext} 不存在`);
      }
    }
    const jsonFiles = walk(root).filter((f) => f.endsWith('.json') && !['project.config.json', 'package.json', 'package-lock.json', 'sitemap.json'].includes(path.basename(f)));
    for (const jf of jsonFiles) {
      const r = readJson(jf);
      if (!r.ok) {
        errors.push(`${rel(root, jf)} 不是合法 JSON：${r.error}`);
        continue;
      }
      const uc = r.data.usingComponents || {};
      for (const key of Object.keys(uc)) {
        count += 1;
        const base = resolveComponent(root, jf, uc[key]);
        for (const ext of ['js', 'json', 'wxml', 'wxss']) {
          if (!exists(base + '.' + ext)) errors.push(`${rel(root, jf)} 的组件 ${key} 缺少 ${rel(root, base)}.${ext}`);
        }
      }
    }
    add(1, '页面 4 文件齐全，usingComponents 路径存在', count, errors);
  }

  const wxmlFiles = walk(root).filter((f) => f.endsWith('.wxml'));

  // 规则 2、3、9：事件绑定
  {
    const e2 = [];
    const e3 = [];
    const e9 = [];
    let c2 = 0;
    let c3 = 0;
    let c9 = 0;
    for (const wf of wxmlFiles) {
      const text = read(wf);
      const jsFile = wf.replace(/\.wxml$/, '.js');
      const jsText = exists(jsFile) ? read(jsFile) : null;
      const jsonFile = wf.replace(/\.wxml$/, '.json');
      const local = exists(jsonFile) && readJson(jsonFile).ok ? readJson(jsonFile).data.usingComponents || {} : {};
      const usings = Object.assign({}, app.usingComponents, local);
      const name = rel(root, wf);
      for (const t of parseWxml(text)) {
        let hasBind = false;
        for (const attr of t.attrs) {
          const ev = parseEvent(attr);
          if (!ev) continue;
          hasBind = true;
          const line = lineOf(text, attr.index);
          const value = (attr.value || '').trim();
          c9 += 1;
          if (!value) {
            e9.push(`${name}:${line} ${attr.name} 值为空（假按钮）`);
            continue;
          }
          if (!value.includes('{{')) {
            c2 += 1;
            if (jsText === null) e2.push(`${name}:${line} ${value} 没有同名 js 文件`);
            else if (!definesMember(jsText, value)) e2.push(`${name}:${line} ${value} 在 ${rel(root, jsFile)} 中没有对应方法`);
          }
          // 规则 3：自定义组件事件必须被该组件 triggerEvent
          if (usings[t.tag] && !NATIVE_EVENTS.has(ev.event)) {
            c3 += 1;
            const cBase = resolveComponent(root, exists(jsonFile) && local[t.tag] ? jsonFile : appPath, usings[t.tag]);
            const cJs = cBase + '.js';
            if (!exists(cJs)) e3.push(`${name}:${line} <${t.tag}> 的组件脚本不存在`);
            else if (!triggeredEvents(read(cJs)).has(ev.event)) e3.push(`${name}:${line} <${t.tag}> 绑定了 ${ev.event}，组件没有 triggerEvent('${ev.event}')`);
          }
        }
        if (t.tag === 'button' && !hasBind) {
          const hasNative = t.attrs.some((a) => a.name === 'open-type' || a.name === 'form-type');
          c9 += 1;
          if (!hasNative) e9.push(`${name}:${lineOf(text, t.index)} <button> 没有任何绑定`);
        }
      }
    }
    add(2, 'WXML 事件绑定在 js 中有对应方法', c2, e2);
    add(3, '组件事件都有 triggerEvent', c3, e3);
    add(9, '无假按钮（绑定非空，button 有绑定）', c9, e9);
  }

  // 规则 4：wxml/wxss 无网络图片地址
  {
    const errors = [];
    let count = 0;
    const files = walk(root).filter((f) => f.endsWith('.wxml') || f.endsWith('.wxss'));
    for (const f of files) {
      const text = read(f);
      const re = /(src\s*=\s*["']\s*https?:\/\/|url\(\s*["']?\s*https?:\/\/)/g;
      count += 1;
      let m;
      while ((m = re.exec(text))) errors.push(`${rel(root, f)}:${lineOf(text, m.index)} 出现网络图片地址`);
    }
    add(4, 'wxml/wxss 无 http(s) 图片地址', count, errors);
  }

  const sources = sourceFiles(root);

  // 规则 5：密钥字样
  {
    const errors = [];
    for (const f of sources) {
      const text = read(f);
      const lines = text.split('\n');
      lines.forEach((ln, i) => {
        for (const re of SECRET_PATTERNS) {
          if (re.test(ln)) {
            errors.push(`${rel(root, f)}:${i + 1} 命中 ${re}`);
            break;
          }
        }
      });
    }
    add(5, '源码无密钥字样', sources.length, errors);
  }

  // 规则 6：代码里不写死环境 ID；config.example.js 为占位；config.js 被 .gitignore 忽略
  {
    const errors = [];
    const appJs = path.join(root, 'app.js');
    if (exists(appJs) && /ENV_ID\s*=\s*['"][^'"]+['"]/.test(read(appJs))) errors.push('app.js 写死了环境 ID，请改为本机 config.js');
    const ex = path.join(root, 'config.example.js');
    if (!exists(ex)) errors.push('缺少 config.example.js');
    else if (!/envId:\s*'your-env-id-here'/.test(read(ex))) errors.push('config.example.js 的 envId 应为占位 your-env-id-here');
    const gi = path.join(root, '.gitignore');
    if (!exists(gi) || !/^\/?config\.js$/m.test(read(gi))) errors.push('.gitignore 没有忽略 config.js');
    for (const f of sources) {
      if (/envId:\s*'(?!your-env-id-here)[A-Za-z0-9_-]{3,}'/.test(read(f)) && !/test\//.test(rel(root, f))) errors.push(`${rel(root, f)} 疑似写死了环境 ID`);
    }
    add(6, '代码不写死环境 ID，config.js 被忽略', sources.length, errors);
  }

  // 规则 7：模型名白名单
  {
    const errors = [];
    let count = 0;
    for (const f of sources) {
      const text = read(f);
      const re = /\bhy(?:\d|-image)[a-z0-9.-]*|\bdeepseek-[a-z0-9.-]+/g;
      let m;
      while ((m = re.exec(text))) {
        const name = m[0].replace(/[.-]+$/, '');
        count += 1;
        const bad = /^hy3/.test(name) || /^hy4-preview/.test(name);
        if (bad || !MODEL_WHITELIST.has(name)) errors.push(`${rel(root, f)}:${lineOf(text, m.index)} 模型名 ${name} 不在白名单`);
      }
    }
    add(7, '模型名在白名单内', count, errors);
  }

  // 规则 8：页面 wxml 含 themeClass（简洁版没有 tabBar）
  {
    const errors = [];
    let count = 0;
    for (const p of pages) {
      const wx = path.join(root, p + '.wxml');
      count += 1;
      if (exists(wx) && !read(wx).includes('themeClass')) errors.push(`${p}.wxml 缺少 themeClass`);
    }
    add(8, '页面含 themeClass', count, errors);
  }

  // 规则 10：假数据（手机号、身份证号、邮箱）
  {
    const errors = [];
    for (const f of sources) {
      const text = read(f);
      for (const p of FAKE_DATA_PATTERNS) {
        const m = p.re.exec(text);
        if (m) errors.push(`${rel(root, f)}:${lineOf(text, m.index)} 疑似${p.name}：${m[0]}`);
      }
    }
    add(10, '无手机号/身份证号/邮箱', sources.length, errors);
  }

  // 规则 11：中英语言包 key 一一对应且非空
  {
    const errors = [];
    let count = 0;
    const zhFile = path.join(root, 'locales/zh.js');
    const enFile = path.join(root, 'locales/en.js');
    if (!exists(zhFile) || !exists(enFile)) {
      errors.push('缺少 locales/zh.js 或 locales/en.js');
    } else {
      let zh;
      let en;
      try { zh = require(zhFile); } catch (e) { errors.push('locales/zh.js 无法加载：' + e.message); }
      try { en = require(enFile); } catch (e) { errors.push('locales/en.js 无法加载：' + e.message); }
      if (zh && en) {
        const fz = flatten(zh);
        const fe = flatten(en);
        const kz = Object.keys(fz);
        const ke = Object.keys(fe);
        count = kz.length;
        kz.forEach((k) => { if (!(k in fe)) errors.push(`en.js 缺少 key：${k}`); });
        ke.forEach((k) => { if (!(k in fz)) errors.push(`zh.js 缺少 key：${k}`); });
        // tag 是可选角标，允许为空字符串
        const optional = (k) => /(^|.)tag$/.test(k);
        kz.forEach((k) => {
          if (typeof fz[k] !== 'string' || (!fz[k].trim() && !optional(k))) errors.push(`zh.js 的 ${k} 为空或不是字符串`);
        });
        ke.forEach((k) => {
          if (typeof fe[k] !== 'string' || (!fe[k].trim() && !optional(k))) errors.push(`en.js 的 ${k} 为空或不是字符串`);
        });
      }
    }
    add(11, '中英语言包 key 一一对应且非空', count, errors);
  }

  results.sort((a, b) => a.id - b.id);
  return results;
}

function main() {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const results = runChecks(root);
  let failed = 0;
  for (const r of results) {
    const ok = r.errors.length === 0;
    if (!ok) failed += 1;
    console.log(`${ok ? '通过' : '失败'}  规则${r.id} ${r.name}（检查 ${r.count} 项）`);
    for (const e of r.errors) console.log('    ' + e);
  }
  console.log(failed ? `\n共 ${failed} 条规则失败` : '\n全部规则通过');
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main();

module.exports = { runChecks, parseWxml, definesMember, flatten };
