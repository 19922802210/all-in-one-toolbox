// 中英双语界面：语言包、取词、语言判定、设置与备份、页面/组件切换、WXML 与源码引用的 key
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const i18n = require('../utils/i18n');
const zh = require('../locales/zh');
const en = require('../locales/en');
const { memory } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const CJK = /[\u3400-\u9fff]/;
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 隐藏的旧工具页（工具箱首页只显示单位换算、字数统计、货币换算）保持原样中文；对话/OCR/翻译页由另一路负责
const LEGACY_TOOLS = new Set(['timestamp', 'json', 'textlines', 'case', 'url', 'base64', 'password', 'datediff', 'qrcode']);
const PARENT_PAGES = new Set(['pages/chat', 'pages/ocr', 'pages/translate']);
const isLegacyToolFile = (f) => /^pages\/tools\/([^/]+)\//.test(f) && LEGACY_TOOLS.has(f.split('/')[2]);
const isParentPageFile = (f) => [...PARENT_PAGES].some((p) => f === p || f.startsWith(p + '/'));

function walk(dir, out = []) {
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) {
      if (!PARENT_PAGES.has(rel)) walk(rel, out);
    } else out.push(rel);
  });
  return out;
}

const inScopePages = () => walk('pages').filter((f) => !isLegacyToolFile(f));
const allComponents = () => walk('components');

test.afterEach(() => { i18n.setLang('zh'); });

// ---------- 语言包 ----------

test('zh 与 en 的 key 完全一致，无空值（模型标签允许为空），数组长度一致', () => {
  const a = i18n.flatten(zh);
  const b = i18n.flatten(en);
  assert.deepStrictEqual(Object.keys(a).sort(), Object.keys(b).sort());
  const allowEmpty = new Set(['models.dsFlash.tag', 'models.dsFlash1017.tag']);
  Object.keys(a).forEach((k) => {
    if (!allowEmpty.has(k)) {
      assert.ok(String(a[k]).trim() !== '', 'zh 空值 ' + k);
      assert.ok(String(b[k]).trim() !== '', 'en 空值 ' + k);
    }
  });
  assert.strictEqual(i18n.t('fmt.weekdays', null, 'zh').length, 7);
  assert.strictEqual(i18n.t('fmt.weekdays', null, 'en').length, 7);
  assert.ok(Object.keys(a).length > 700, '文案条数: ' + Object.keys(a).length);
});

test('英文包里没有汉字（语言选项本身除外）', () => {
  const b = i18n.flatten(en);
  const hits = Object.keys(b).filter((k) => CJK.test(String(b[k])));
  const allowed = new Set(['common.langZh', 'settings.language']);
  assert.deepStrictEqual(hits.filter((k) => !allowed.has(k)), []);
});

test('英文模板、预设、风格、快捷提问、模型、工具都没有汉字', () => {
  i18n.setLang('en');
  const { TEMPLATES } = require('../config/copy-templates');
  const { PROMPT_PRESETS, CHIPS } = require('../config/chat-presets');
  const { STYLES } = require('../config/image-options');
  const { MODELS } = require('../config/models');
  const { TOOLS, VISIBLE_TOOLS } = require('../config/tools');
  const unit = require('../pages/tools/unit/logic');
  const currency = require('../pages/tools/currency/logic');
  const copy = require('../pages/copy/logic');
  TEMPLATES.forEach((tpl) => {
    assert.ok(!CJK.test(tpl.name + tpl.desc + tpl.category), tpl.id);
    tpl.fields.forEach((f) => assert.ok(!CJK.test(f.label + f.placeholder + (f.options || []).join('')), tpl.id + '.' + f.key));
    assert.ok(!CJK.test(tpl.buildPrompt({})), tpl.id + ' 空表单的英文提示词不应有中文');
  });
  PROMPT_PRESETS.forEach((p) => assert.ok(!CJK.test(p.name + p.text), p.id));
  CHIPS.forEach((c) => assert.ok(!CJK.test(c.label + c.text), c.id));
  STYLES.forEach((s) => assert.ok(!CJK.test(s.name + s.words), s.key));
  MODELS.forEach((m) => assert.ok(!CJK.test(m.name + m.desc + (m.tag || '')), m.id));
  TOOLS.concat(VISIBLE_TOOLS).forEach((x) => assert.ok(!CJK.test(x.name + x.desc), x.id));
  unit.CATEGORIES.forEach((c) => {
    assert.ok(!CJK.test(c.name), c.id);
    c.units.forEach((u) => assert.ok(!CJK.test(u.name), u.id));
  });
  currency.CURRENCIES.forEach((c) => assert.ok(!CJK.test(c.name), c.id));
  assert.ok(!CJK.test(copy.systemPrompt()));
  assert.match(copy.systemPrompt(), /English/);
});

// ---------- t()、语言判定 ----------

test('t：取词、参数替换、缺 key 回退中文再回退 key 本身', () => {
  i18n.setLang('en');
  assert.strictEqual(i18n.t('common.copied'), 'Copied');
  assert.strictEqual(i18n.t('storage.sessionFull', { n: 50 }), 'You already have 50 chats. Delete an old one first');
  assert.strictEqual(i18n.t('no.such.key'), 'no.such.key');
  assert.strictEqual(i18n.t('common.copied', null, 'zh'), '已复制');
  assert.strictEqual(i18n.t('storage.sessionFull', { n: 7 }, 'zh'), '会话已满 7 个，请先删除旧会话');
  assert.strictEqual(i18n.fill('a {x} b {y}', { x: 1 }), 'a 1 b {y}');
  assert.strictEqual(i18n.t('fmt.weekdays').length, 7);
  // 当前语言缺 key 时回退中文
  zh.__probe = '只有中文';
  assert.strictEqual(i18n.t('__probe'), '只有中文');
  delete zh.__probe;
  // 分区合并：common 始终包含，后面的分区覆盖前面
  const d = i18n.dict(['settings']);
  assert.strictEqual(d.ok, 'OK');
  assert.strictEqual(d.language, '语言 / Language');
  assert.strictEqual(i18n.dict(['home']).entriesTitle, 'Features');
});

test('语言判定：zh 开头为中文，其余为英文，读不到用中文；auto 跟随系统，手动选择优先', () => {
  const sys = (language) => () => ({ getAppBaseInfo: () => ({ language }) });
  assert.strictEqual(i18n.detectLang(sys('zh_CN')), 'zh');
  assert.strictEqual(i18n.detectLang(sys('zh-TW')), 'zh');
  assert.strictEqual(i18n.detectLang(sys('en')), 'en');
  assert.strictEqual(i18n.detectLang(sys('ja')), 'en');
  assert.strictEqual(i18n.detectLang(() => null), 'zh');
  assert.strictEqual(i18n.detectLang(() => ({ getSystemInfoSync: () => ({ language: 'fr' }) })), 'en');
  assert.strictEqual(i18n.setLang('auto', sys('en_US')), 'en');
  assert.strictEqual(i18n.getPref(), 'auto');
  assert.strictEqual(i18n.setLang('zh', sys('en_US')), 'zh');
  assert.strictEqual(i18n.setLang('en', sys('zh_CN')), 'en');
  assert.strictEqual(i18n.getPref(), 'en');
  assert.strictEqual(i18n.setLang('klingon'), 'zh');
  assert.strictEqual(i18n.getPref(), 'auto');
  assert.deepStrictEqual(i18n.PREFS, ['auto', 'zh', 'en']);
});

// ---------- 设置与备份 ----------

test('设置：lang 默认 auto，可保存；备份导出带 lang，旧备份缺该字段仍可导入并回到 auto', () => {
  const { storage } = memory();
  assert.strictEqual(storage.getSettings().lang, 'auto');
  assert.strictEqual(storage.patchSettings({ lang: 'en' }).ok, true);
  assert.strictEqual(storage.getSettings().lang, 'en');
  const backupLib = require('../utils/backup');
  const out = backupLib.buildBackup(storage);
  assert.strictEqual(out.data.settings.lang, 'en');
  assert.strictEqual(backupLib.validateBackup(out).ok, true);

  // 旧版本备份：settings 里没有 lang
  const old = JSON.parse(JSON.stringify(out));
  delete old.data.settings.lang;
  assert.strictEqual(backupLib.validateBackup(old).ok, true);
  const target = memory().storage;
  assert.strictEqual(backupLib.applyBackup(target, old).ok, true);
  assert.strictEqual(target.getSettings().lang, 'auto');

  // 非法取值被拦下
  const bad = JSON.parse(JSON.stringify(out));
  bad.data.settings.lang = 'xx';
  const res = backupLib.validateBackup(bad);
  assert.strictEqual(res.ok, false);
  assert.ok(res.errors.some((e) => /语言/.test(e)));
  i18n.setLang('en');
  assert.ok(backupLib.validateBackup(bad).errors.some((e) => /Language/.test(e)));
});

test('英文界面的存储、备份与 AI 错误提示是英文', () => {
  i18n.setLang('en');
  const { storage, adapter } = memory();
  assert.strictEqual(storage.renameSession('nope', 'x').message, 'Chat not found');
  assert.strictEqual(storage.addFav({ type: 'copy', content: ' ' }).message, 'Nothing to favorite');
  const backupLib = require('../utils/backup');
  assert.deepStrictEqual(backupLib.validateBackup({}).errors, ['Not a backup file from this toolbox']);
  const core = require('../services/ai-core');
  const e = core.normalizeError({ message: 'request:fail timeout' });
  assert.strictEqual(e.code, 'E_TIMEOUT');
  assert.match(e.message, /Waited too long/);
  // 辅助数据写失败的英文提示
  const { createStorage } = require('../utils/storage');
  const notes = [];
  const st = createStorage(Object.assign({}, adapter, { set: () => { throw new Error('full'); } }), { notifyAux: (text, info) => notes.push([text, info.what]) });
  st.pushRecent({ key: 'a', type: 'tool', title: 'A', path: '/pages/tools/json/index' });
  assert.match(notes[0][0], /Recent could not be saved/);
  assert.strictEqual(notes[0][1], 'Recent');
  i18n.setLang('zh');
  assert.match(core.normalizeError({ message: 'request:fail timeout' }).message, /等太久了/);
});

// ---------- 发给模型的内容 ----------

test('12 个模板在中英文下 buildPrompt 都非空，且带入填写内容', () => {
  const { TEMPLATES } = require('../config/copy-templates');
  ['zh', 'en'].forEach((lang) => {
    i18n.setLang(lang);
    assert.strictEqual(TEMPLATES.length, 12);
    TEMPLATES.forEach((tpl) => {
      const values = {};
      tpl.fields.forEach((f) => { values[f.key] = 'VAL_' + f.key; });
      const prompt = tpl.buildPrompt(values);
      assert.ok(prompt.trim().length > 20, `${lang} ${tpl.id}`);
      tpl.fields.forEach((f) => assert.ok(prompt.includes('VAL_' + f.key), `${lang} ${tpl.id} 缺 ${f.key}`));
      assert.ok(!/\{\w+\}/.test(prompt), `${lang} ${tpl.id} 有未替换的占位符`);
      assert.ok(tpl.buildPrompt({}).trim().length > 20, `${lang} ${tpl.id} 空表单`);
    });
  });
});

test('英文界面：文案写作要求与模板提示词是英文；下拉值跨语言按序号对应', () => {
  i18n.setLang('en');
  const copy = require('../pages/copy/logic');
  const msgs = copy.buildMessages(copy.getTemplate('weekly'), {});
  assert.match(msgs[0].content, /English/);
  assert.match(msgs[1].content, /^Please write a weekly work report/);
  const tpl = copy.getTemplate('moments');
  const zhValues = { tone: '幽默', size: '长（200 字左右）', topic: '周年庆' };
  const norm = copy.normalizeSelects(tpl, zhValues);
  assert.strictEqual(norm.tone, 'Humorous');
  assert.strictEqual(norm.size, 'Long (about 200 words)');
  assert.strictEqual(norm.topic, '周年庆');
  assert.strictEqual(copy.normalizeSelects(tpl, { tone: '不存在' }).tone, 'Relaxed');
  assert.deepStrictEqual(copy.restoreDraft(tpl, { tone: '商务' }), { tone: 'Business' });
  i18n.setLang('zh');
  assert.strictEqual(copy.normalizeSelects(tpl, { tone: 'Humorous' }).tone, '幽默');
});

// ---------- WXML 与源码引用的 key 都存在 ----------

function sectionsOf(jsText) {
  const m = /i18n:\s*\[([^\]]*)\]/.exec(jsText) || /i18nBehavior\(\[([^\]]*)\]\)/.exec(jsText);
  return m ? (m[1].match(/'([\w]+)'/g) || []).map((s) => s.slice(1, -1)) : [];
}

test('每个 WXML 里用到的 {{t.xxx}} 在中英文两个语言包里都有定义', () => {
  const wxmls = inScopePages().concat(allComponents(), ['custom-tab-bar/index.wxml']).filter((f) => f.endsWith('.wxml'));
  let checked = 0;
  wxmls.forEach((f) => {
    const text = read(f).replace(/<!--[\s\S]*?-->/g, '');
    const used = new Set();
    let m;
    const re = /\bt\.(\w+)/g;
    while ((m = re.exec(text))) used.add(m[1]);
    if (!used.size) return;
    const js = f.replace(/\.wxml$/, '.js');
    const sections = sectionsOf(read(js));
    ['zh', 'en'].forEach((lang) => {
      i18n.setLang(lang);
      const dict = i18n.dict(sections);
      used.forEach((k) => {
        checked += 1;
        assert.ok(dict[k] !== undefined && dict[k] !== '', `${f} 用了 t.${k}，但 ${lang} 的分区 [${sections}] 里没有`);
      });
    });
  });
  assert.ok(checked > 250, '检查数量: ' + checked);
});

test('源码里 t(\'字面量\') 的 key 在两个语言包里都存在', () => {
  const files = ['app.js', 'custom-tab-bar/index.js'].concat(
    ['pages', 'components', 'utils', 'services', 'config'].reduce((acc, d) => acc.concat(walk(d)), [])
  ).filter((f) => f.endsWith('.js') && f !== 'utils/i18n.js' && f !== 'utils/qrcode.js' && !isParentPageFile(f) && !isLegacyToolFile(f));
  const flatZh = i18n.flatten(zh);
  const flatEn = i18n.flatten(en);
  const has = (flat, key) => Object.keys(flat).some((k) => k === key || k.startsWith(key + '.'));
  let checked = 0;
  files.forEach((f) => {
    const text = read(f);
    const re = /\bt\(\s*'([A-Za-z_][\w.]*)'(?!\s*\+)/g; // 排除 t('about.privacy' + i) 这类拼接
    let m;
    while ((m = re.exec(text))) {
      checked += 1;
      assert.ok(has(flatZh, m[1]), `${f}: zh 缺 ${m[1]}`);
      assert.ok(has(flatEn, m[1]), `${f}: en 缺 ${m[1]}`);
    }
  });
  assert.ok(checked > 250, '检查数量: ' + checked);
});

test('源码里用字符串拼出来的 key（toolsCfg.xxx、tpl.xxx 等）对每个 id 都存在', () => {
  const flatZh = i18n.flatten(zh);
  const flatEn = i18n.flatten(en);
  ['zh', 'en'].forEach((lang) => {
    const flat = lang === 'zh' ? flatZh : flatEn;
    const { TOOLS } = require('../config/tools');
    const ids = TOOLS.map((x) => x.id).concat('currency');
    ids.forEach((id) => { ['name', 'desc'].forEach((f) => assert.ok(flat[`toolsCfg.${id}.${f}`], `${lang} toolsCfg.${id}.${f}`)); });
    ['photo', 'illust', 'poster', 'guofeng', 'cyber', 'water', 'render3d', 'pixel'].forEach((k) => {
      assert.ok(flat[`styles.${k}.name`], k);
      assert.ok(flat[`styles.${k}.words`], k);
    });
    ['E_SDK_MISSING', 'E_MODEL_OFFLINE', 'E_QUOTA', 'E_RATE', 'E_MODERATION', 'E_AUTH', 'E_NO_ENV', 'E_PARAM', 'E_TIMEOUT', 'E_NET', 'E_SERVER', 'E_EMPTY', 'E_STREAM_SHAPE', 'E_IDLE', 'E_IMAGE_TIMEOUT', 'E_STORAGE', 'E_UNKNOWN'].forEach((c) => assert.ok(flat['errors.' + c], c));
    ['chat', 'image', 'copy', 'tools', 'ocr', 'translate', 'mine'].forEach((e) => assert.ok(flat['home.entries.' + e], e));
    ['favorites', 'usage', 'backup', 'settings', 'about'].forEach((e) => {
      assert.ok(flat[`mine.entries.${e}.name`], e);
      assert.ok(flat[`mine.entries.${e}.desc`], e);
    });
    ['chat', 'gallery', 'usage', 'favs', 'cache'].forEach((e) => {
      assert.ok(flat[`settings.clearItems.${e}.name`], e);
      assert.ok(flat[`settings.clearItems.${e}.desc`], e);
    });
    ['office', 'marketing', 'language'].forEach((c) => assert.ok(flat['copy.categories.' + c], c));
    const { TEMPLATES } = require('../config/copy-templates');
    TEMPLATES.forEach((tpl) => {
      ['name', 'desc', 'prompt'].forEach((k) => assert.ok(flat[`tpl.${tpl.id}.${k}`], `${tpl.id}.${k}`));
      tpl.fields.forEach((f) => {
        assert.ok(flat[`tpl.${tpl.id}.f.${f.key}.label`], `${tpl.id}.${f.key}.label`);
        if (f.type === 'select') {
          assert.ok(flat[`tpl.${tpl.id}.opts.${f.key}.0`], `${tpl.id}.${f.key}.opts.0`);
          assert.ok(flat[`tpl.${tpl.id}.opts.${f.key}.1`], `${tpl.id}.${f.key}.opts.1`);
        } else assert.ok(flat[`tpl.${tpl.id}.f.${f.key}.ph`], `${tpl.id}.${f.key}.ph`);
      });
    });
    ['safety.fb.measure', 'leave.fb.to'].forEach((k) => assert.ok(flat[`tpl.${k}`], k));
    ['length', 'weight', 'temperature', 'mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi', 'chi', 'li', 'mg', 'g', 'kg', 't', 'jin', 'liang', 'lb', 'oz', 'C', 'F', 'K'].forEach((u) => assert.ok(flat['tool_unit.' + u], u));
    ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'AUD', 'CAD', 'CHF', 'SGD', 'KRW', 'NZD'].forEach((c) => assert.ok(flat['tool_currency.names.' + c], c));
    ['hy4-flash', 'hy4', 'dsFlash', 'dsFlash1017'].forEach((m) => {
      assert.ok(flat[`models.${m}.name`], m);
      assert.ok(flat[`models.${m}.desc`], m);
    });
    ['general', 'office', 'security', 'translator', 'coder'].forEach((p) => {
      assert.ok(flat[`presets.${p}.name`], p);
      assert.ok(flat[`presets.${p}.text`], p);
    });
    ['weekly', 'notice', 'translate', 'title', 'polish', 'summary', 'mail', 'minutes'].forEach((c) => {
      assert.ok(flat[`chips.${c}.label`], c);
      assert.ok(flat[`chips.${c}.text`], c);
    });
    ['auto', 'zh', 'en'].forEach((p) => assert.ok(flat['common.lang' + p[0].toUpperCase() + p.slice(1)], p));
    ['system', 'light', 'dark'].forEach((p) => assert.ok(flat['common.theme' + p[0].toUpperCase() + p.slice(1)], p));
    ['recent', 'draft', 'usage'].forEach((w) => assert.ok(flat['storage.aux.' + w], w));
  });
});

test('范围内页面的 WXML 与 JSON 没有硬编码中文（旧隐藏工具页除外）', () => {
  const files = inScopePages().concat(allComponents(), ['custom-tab-bar/index.wxml', 'custom-tab-bar/index.json']).filter((f) => /\.(wxml|json)$/.test(f));
  const hits = [];
  files.forEach((f) => {
    read(f).replace(/<!--[\s\S]*?-->/g, '').split('\n').forEach((ln, i) => { if (CJK.test(ln)) hits.push(`${f}:${i + 1}`); });
  });
  assert.deepStrictEqual(hits, []);
  // 旧隐藏工具页保持中文（不在本次双语范围内）
  assert.ok(CJK.test(read('pages/tools/json/index.wxml')));
  assert.ok(CJK.test(read('pages/tools/json/index.json')));
  // 空状态/错误组件默认文案改由语言包兜底
  assert.match(read('components/aio-empty/index.wxml'), /\{\{title \|\| t\.emptyTitle\}\}/);
  assert.match(read('components/aio-error/index.wxml'), /\{\{title \|\| t\.errorTitle\}\}/);
  assert.match(read('components/aio-error/index.wxml'), /\{\{retryText \|\| t\.retry\}\}/);
});

// ---------- 英文界面下的逻辑文案 ----------

test('英文界面下的页面逻辑文案：首页、生图、设置、收藏、用量、备份、关于', () => {
  i18n.setLang('en');
  const home = require('../pages/home/logic');
  assert.strictEqual(home.mainEntries()[2].name, 'Copy Studio');
  assert.strictEqual(home.mainEntries().length, 7);
  assert.strictEqual(home.toolEntries()[0].name, 'Unit converter');
  assert.strictEqual(home.overviewFrom({ total: { calls: 3, estimatedCalls: 1, timeouts: 2 } }).estimateHint, '1 calls use estimated Token counts; 2 calls timed out and may still be billed');
  assert.strictEqual(home.overviewFrom({}).note, 'Local estimate. The CloudBase console is the source of truth');
  assert.strictEqual(home.greetingInfo(new Date(2026, 0, 5, 9, 0, 0)).greeting, 'Good morning');
  assert.strictEqual(home.greetingInfo(new Date(2026, 0, 5, 9, 0, 0)).dateText, '2026-01-05 Monday');
  const recent = home.recentRows([
    { key: 'tool:unit', title: '单位换算', path: '/pages/tools/unit/index', type: 'tool', ts: 2 },
    { key: 'copy:weekly', title: '工作周报', path: '/pages/copy/editor/index?id=weekly', type: 'copy', ts: 1 }
  ]);
  assert.deepStrictEqual(recent.map((r) => r.title), ['Unit converter', 'Weekly report']);
  assert.deepStrictEqual(home.promptRows([{ id: 'f1', type: 'prompt', content: 'hello', ts: 1 }])[0].targetName, 'Use in Chat');

  const image = require('../pages/image/logic');
  assert.strictEqual(image.validatePrompt('').message, 'Describe the picture you want first');
  assert.strictEqual(image.validatePrompt('x'.repeat(501)).message, 'Prompts can have at most 500 characters');
  assert.strictEqual(image.styleRows('photo')[0].name, 'Photo');
  assert.strictEqual(image.composePrompt('a cat', 'photo'), 'a cat, Realistic photography, natural light, crisp detail');
  assert.strictEqual(image.menuItems({ usable: false }, false).map((x) => x.text).join('|'), 'Reuse prompt|Delete');
  assert.match(image.downloadFailText('downloadFile:fail domain list', 'https://a.example.com/x.png'), /a\.example\.com/);
  assert.strictEqual(image.decorateGallery([{ id: 'a', prompt: 'p', size: '1024x1024', missingFile: true }])[0].notice, 'Image file is not on this phone');
  const card = image.unsavedCard({ saved: { persisted: false }, image: { url: 'https://x/a.png' }, storeError: { message: 'Storage is full' } }, 'p', '1024x1024');
  assert.match(card.notice, /could not be added to the gallery: Storage is full/);
  assert.match(card.notice, /valid for 12 hours/);

  const settings = require('../pages/settings/logic');
  assert.deepStrictEqual(settings.themeRows('dark').map((r) => r.name), ['System', 'Light', 'Dark']);
  assert.strictEqual(settings.CLEAR_ITEMS[0].name, 'Chat history');
  assert.strictEqual(settings.modelRows('hy4-flash', Date.parse('2027-02-01'))[2].note, 'Retired');
  assert.strictEqual(settings.modelRows('hy4-flash', Date.parse('2027-01-10'))[2].note, 'Retiring soon');
  assert.strictEqual(settings.runClear(memory().storage, 'nope').message, 'Unknown item');

  const favorites = require('../pages/favorites/logic');
  const rows = favorites.toRows([{ id: 'f1', type: 'prompt', content: 'hello', ts: 1 }]);
  assert.strictEqual(rows[0].typeName, 'Chat prompts');
  assert.strictEqual(rows[0].carryText, 'Use in Chat');
  assert.deepStrictEqual(favorites.menuItems(rows[0]).map((x) => x.text), ['Copy', 'Use in Chat', 'Delete']);

  const usage = require('../pages/usage/logic');
  const view = usage.shapeSummary({ total: { calls: 2, tokens: 1500, images: 0, timeouts: 1 }, byModel: [{ model: 'hy4', calls: 2, tokens: 1500, promptTokens: 1000, completionTokens: 500 }] });
  assert.strictEqual(view.total.name, 'Total');
  assert.strictEqual(view.rows[0].callsText, '2 calls');
  assert.strictEqual(view.rows[0].name, 'Hunyuan 4');
  assert.strictEqual(usage.estimateText({ calls: 3, estimatedCalls: 0 }), 'Tokens come from the usage returned by the API');
  assert.match(usage.timeoutText({ timeouts: 2 }), /2 of these calls timed out/);

  const backup = require('../pages/backup/logic');
  assert.strictEqual(backup.parseImport('').error, 'Nothing to import. Paste the backup JSON or pick a file first');
  assert.strictEqual(backup.summaryLines({ sessions: 1, messages: 2, favs: 3, gallery: 4 })[0], '1 chats, 2 messages');
  assert.strictEqual(backup.failText({ untouched: true, error: 'x' }), 'Import failed: x');
  assert.match(backup.confirmContent({ sessions: 1, messages: 1, favs: 1, gallery: 0 }), /overwrites all existing data/);

  const about = require('../pages/about/logic');
  assert.match(about.quotaParagraphs()[0], /Hunyuan 4 Flash, Hunyuan 4, DeepSeek V4\.1 Flash/);
  assert.match(about.quotaParagraphs()[3], /"Hunyuan 4 Flash"/);
  assert.strictEqual(about.infoRows({ envId: '', version: '0.1.0', sdkVersion: '3.17.4' })[0].value, 'Not configured');
  assert.strictEqual(about.LIBS[0].use, 'QR code generation');
});

test('英文界面下的文案工坊与工具逻辑文案', () => {
  i18n.setLang('en');
  const copy = require('../pages/copy/logic');
  assert.strictEqual(copy.getTemplate('weekly').name, 'Weekly report');
  assert.deepStrictEqual(copy.categoryRows('office').map((r) => r.name), ['All', 'Office', 'Marketing', 'Language']);
  assert.strictEqual(copy.filterTemplates({ category: 'Marketing' }).length, 3);
  assert.strictEqual(copy.filterTemplates({ keyword: 'weekly' }).map((tpl) => tpl.id)[0], 'weekly');
  assert.ok(copy.validate(copy.getTemplate('leave'), {}).message.startsWith('Please fill in first'));
  assert.ok(copy.validate(copy.getTemplate('leave'), Object.assign(copy.defaultValues(copy.getTemplate('leave')), { name: 'x', range: 'y', reason: 'z' })).ok);
  assert.match(copy.temperatureNote(copy.getTemplate('translate')), /temperature 0\.3/);
  assert.ok(copy.favPayload(copy.getTemplate('weekly'), 'done').title.startsWith('Weekly report: '));

  const unit = require('../pages/tools/unit/logic');
  assert.strictEqual(unit.CATEGORIES[0].name, 'Length');
  assert.strictEqual(unit.convertText('temperature', 'C', 'K', 'abc').message, 'Numbers only, e.g. 12.5 or -3');
  assert.strictEqual(unit.convertText('temperature', 'C', 'K', '-500').message, 'Temperature cannot be below absolute zero (-273.15℃)');
  assert.strictEqual(unit.CATEGORIES[0].units[0].name, 'Millimeter');

  const wc = require('../pages/tools/wordcount/logic');
  assert.strictEqual(wc.rows(wc.count('hi there'))[3].label, 'English words');
  assert.strictEqual(wc.toText(wc.count('hi')).split('\n')[0], 'Characters: 2');

  const currency = require('../pages/tools/currency/logic');
  assert.strictEqual(currency.CURRENCIES[0].name, 'CNY Chinese yuan');
  assert.strictEqual(currency.convert('70', 'CNY', 'USD', { CNY: 7, USD: 1.1, EUR: 1 }), '11');

  const f = require('../utils/format');
  const d = new Date(2026, 0, 5, 9, 0, 0); // 周一早上
  assert.strictEqual(f.greeting(d), 'Good morning');
  assert.strictEqual(f.weekday(d), 'Monday');
  assert.strictEqual(f.formatNumber(123456), '123.5K');
  assert.strictEqual(f.formatNumber(2500000), '2.5M');
  assert.strictEqual(f.formatNumber(3200000000), '3.20B');
  assert.strictEqual(f.formatNumber(999), '999');
  i18n.setLang('zh');
  assert.strictEqual(f.greeting(d), '早上好');
  assert.strictEqual(f.weekday(d), '星期一');
  assert.strictEqual(f.formatNumber(123456), '12.3 万');
  assert.strictEqual(f.formatNumber(250000000), '2.50 亿');
});

test('货币页：英文界面下币种名、来源和错误提示都是英文', () => {
  i18n.setLang('en');
  const store = new Map();
  const app = { globalData: { theme: 'light' }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  global.getApp = () => app;
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    onAppHide() {}, offAppHide() {}, setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    request(o) { o.fail({}); o.complete(); }
  };
  let def;
  global.Page = (d) => { def = d; };
  delete require.cache[require.resolve('../pages/tools/currency/index')];
  require('../pages/tools/currency/index');
  const inst = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); }, selectComponent() { return null; } });
  try {
    inst.onLoad({});
    assert.match(inst.data.error, /^No rates yet\. Go online and retry\./);
    assert.match(inst.data.error, /api\.frankfurter\.dev/);
    assert.strictEqual(inst.data.rows[0].name, 'USD US dollar');
    // 缓存存在但联网失败：用缓存，提示英文
    store.set('dl:fx:frankfurter-v1', JSON.stringify({ base: 'EUR', date: '2026-12-31', rates: { CNY: 7, USD: 1.1 } }));
    inst.onLoad({});
    assert.strictEqual(inst.data.source, 'Offline cache');
    assert.match(inst.data.error, /Update failed/);
    assert.match(inst.data.meta, /Offline cache · rate date 2026-12-31/);
  } finally {
    delete global.Page; delete global.wx; delete global.getApp;
  }
});

// ---------- 切换语言立即生效 ----------

function setupPage(options) {
  const app = { globalData: { theme: 'light' }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  const titles = [];
  global.getApp = () => app;
  global.wx = {
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    setNavigationBarTitle: (o) => titles.push(o.title),
    onAppHide() {}, offAppHide() {}
  };
  let def;
  global.Page = (d) => { def = d; };
  delete require.cache[require.resolve('../utils/page')];
  require('../utils/page').createPage(options);
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) { Object.keys(p).forEach((k) => { this.data[k] = p[k]; }); }
  });
  return { inst, app, titles };
}
const cleanupPage = () => { delete global.Page; delete global.getApp; delete global.wx; };

test('页面：onLoad 取当前语言文案并设置导航栏标题；切换语言后立即更新 t、lang、标题，并调用页面的 onLangChange', () => {
  const calls = [];
  const { inst, app, titles } = setupPage({ i18n: ['settings'], data: {}, onLangChange(lang) { calls.push(lang); } });
  try {
    inst.onLoad({});
    assert.strictEqual(inst.data.t.navTitle, '设置');
    assert.strictEqual(inst.data.lang, 'zh');
    assert.strictEqual(titles[titles.length - 1], '设置');
    assert.strictEqual(app.langListeners.length, 1);
    i18n.setLang('en');
    app.langListeners.forEach((fn) => fn('en'));
    assert.strictEqual(inst.data.t.navTitle, 'Settings');
    assert.strictEqual(inst.data.t.language, '语言 / Language');
    assert.strictEqual(inst.data.lang, 'en');
    assert.strictEqual(titles[titles.length - 1], 'Settings');
    assert.deepStrictEqual(calls, ['zh', 'en']);
    // 卸载后监听被移除
    inst.onUnload();
    assert.strictEqual(app.langListeners.length, 0);
  } finally { cleanupPage(); }
});

test('页面：回到页面时发现语言已变（别处改的），onShow 补一次同步；工具页用工具名作标题', () => {
  const { inst, titles } = setupPage({ i18n: ['tl', 'tool_unit'], navTitleKey: 'toolsCfg.unit.name', data: {} });
  try {
    inst.onLoad({});
    assert.strictEqual(titles[titles.length - 1], '单位换算');
    i18n.setLang('en');
    inst.onShow();
    assert.strictEqual(inst.data.t.from, 'From');
    assert.strictEqual(titles[titles.length - 1], 'Unit converter');
  } finally { cleanupPage(); }
});

test('设置页：语言三选一，选后调用 app.setLanguage 并标出选中项；选项文字不随界面语言变化', () => {
  const L = require('../pages/settings/logic');
  i18n.setLang('en');
  const rows = L.langRows('en');
  assert.deepStrictEqual(rows.map((r) => r.key), ['auto', 'zh', 'en']);
  assert.deepStrictEqual(rows.map((r) => r.selected), [false, false, true]);
  assert.deepStrictEqual(rows.map((r) => r.name), ['System', '中文', 'English']);
  assert.match(read('pages/settings/index.wxml'), /onPickLang/);
  assert.match(read('pages/settings/index.wxml'), /\{\{t\.language\}\}/);
  assert.strictEqual(i18n.t('settings.language'), '语言 / Language');
  assert.strictEqual(i18n.t('settings.language', null, 'zh'), '语言 / Language');
});

test('设置页：onPickLang 调 getApp().setLanguage，选项高亮跟着当前偏好', () => {
  const store = new Map();
  const calls = [];
  const app = {
    globalData: { theme: 'light' }, themeListeners: [], langListeners: [],
    refreshTheme() { return 'light'; },
    setTheme() { return { ok: true }; },
    setLanguage(pref) { calls.push(pref); return { ok: true }; },
    refreshLang() { return 'zh'; }
  };
  global.getApp = () => app;
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    onAppHide() {}, offAppHide() {}, setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    showModal: (o) => o.success({ confirm: true }),
    setClipboardData: (o) => o.success(),
    navigateTo() {}, switchTab() {}
  };
  let def;
  global.Page = (d) => { def = d; };
  [require.resolve('../pages/settings/index'), require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  i18n.setLang('zh');
  try {
    require('../pages/settings/index');
    const inst = Object.assign({}, def, {
      data: JSON.parse(JSON.stringify(def.data)),
      setData(p) { Object.keys(p).forEach((k) => { if (k.startsWith('locks.')) this.data.locks[k.slice(6)] = p[k]; else this.data[k] = p[k]; }); },
      getTabBar() { return { setData() {} }; },
      selectComponent() { return null; }
    });
    inst.onLoad({});
    inst.onShow();
    assert.strictEqual(inst.data.langs.length, 3);
    inst.onPickLang({ currentTarget: { dataset: { key: 'en' } } });
    assert.deepStrictEqual(calls, ['en']);
    assert.match(read('pages/settings/index.wxml'), /data-key="\{\{item\.key\}\}" bindtap="onPickLang"/);
  } finally {
    cleanupPage();
  }
});

test('自定义 tabBar：文字随语言切换', () => {
  let def;
  const app = { globalData: { theme: 'light' }, themeListeners: [], langListeners: [] };
  global.Component = (d) => { def = d; };
  global.getApp = () => app;
  global.wx = {};
  const file = path.join(ROOT, 'custom-tab-bar/index.js');
  delete require.cache[file];
  i18n.setLang('zh');
  try {
    require(file);
    assert.deepStrictEqual(def.data.list.map((x) => x.text), ['首页', '对话', '生图', '工具箱', '我的']);
    const self = Object.assign({}, def.methods, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); } });
    def.lifetimes.attached.call(self);
    assert.strictEqual(app.langListeners.length, 1);
    i18n.setLang('en');
    self.langListener();
    assert.deepStrictEqual(self.data.list.map((x) => x.text), ['Home', 'Chat', 'Create', 'Tools', 'Me']);
    def.lifetimes.detached.call(self);
    assert.strictEqual(app.langListeners.length, 0);
  } finally {
    delete global.Component; delete global.getApp; delete global.wx;
  }
});

test('组件语言混入：attached 取当前语言文案，监听触发后刷新', () => {
  const { i18nBehavior } = require('../utils/i18n-behavior');
  const app = { langListeners: [] };
  global.getApp = () => app;
  i18n.setLang('zh');
  try {
    const b = i18nBehavior([]);
    const self = { data: Object.assign({}, b.data), setData(p) { Object.assign(this.data, p); } };
    b.lifetimes.attached.call(self);
    assert.strictEqual(self.data.t.emptyTitle, '这里还是空的');
    assert.strictEqual(self.data.t.retry, '重试');
    i18n.setLang('en');
    app.langListeners.forEach((fn) => fn());
    assert.strictEqual(self.data.t.emptyTitle, 'Nothing here yet');
    assert.strictEqual(self.data.t.retry, 'Retry');
    b.lifetimes.detached.call(self);
    assert.strictEqual(app.langListeners.length, 0);
  } finally { delete global.getApp; }
});
