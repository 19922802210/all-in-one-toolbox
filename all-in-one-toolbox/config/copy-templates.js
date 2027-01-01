// 文案工坊模板：恰为 12 个指定模板
// 名称、说明、字段标签、占位、选项和发给模型的提示词都在 locales 的 tpl 分区，中英文各一套；
// 这里只放结构（id、分类、图标、字段 key 与类型），文案按当前界面语言现取，英文界面发给模型的提示词也是英文。
// 示例里的人名、公司只用假数据（张三、李四、示例公司），不放真实个人信息。
// 字段 type：text 单行 | textarea 多行 | select 单选（选项在语言包里）
const { t } = require('../utils/i18n');

// 字段结构：def 是 select 缺省时用第几个选项（默认第 0 个）；fb 列出缺省时用语言包 fb 里文案（不是「无」）的 text 字段
const MODEL = [
  { id: 'weekly', category: 'office', icon: 'doc',
    fields: [
      { key: 'name', type: 'text' },
      { key: 'dept', type: 'text' },
      { key: 'done', type: 'textarea' },
      { key: 'plan', type: 'textarea' },
      { key: 'issue', type: 'textarea', required: false },
      { key: 'style', type: 'select' }
    ]
  },
  { id: 'notice', category: 'office', icon: 'doc',
    fields: [
      { key: 'title', type: 'text' },
      { key: 'audience', type: 'text' },
      { key: 'content', type: 'textarea' },
      { key: 'time', type: 'text', required: false },
      { key: 'issuer', type: 'text' }
    ]
  },
  { id: 'safety', category: 'office', icon: 'doc', fb: ['measure'],
    fields: [
      { key: 'site', type: 'text' },
      { key: 'date', type: 'text' },
      { key: 'inspector', type: 'text' },
      { key: 'found', type: 'textarea' },
      { key: 'measure', type: 'textarea', required: false }
    ]
  },
  { id: 'schedule', category: 'office', icon: 'calendar',
    fields: [
      { key: 'period', type: 'text' },
      { key: 'team', type: 'text' },
      { key: 'staff', type: 'textarea' },
      { key: 'rule', type: 'textarea', required: false }
    ]
  },
  { id: 'minutes', category: 'office', icon: 'doc',
    fields: [
      { key: 'topic', type: 'text' },
      { key: 'time', type: 'text' },
      { key: 'people', type: 'text' },
      { key: 'notes', type: 'textarea' }
    ]
  },
  { id: 'leave', category: 'office', icon: 'doc', fb: ['to'],
    fields: [
      { key: 'name', type: 'text' },
      { key: 'kind', type: 'select' },
      { key: 'range', type: 'text' },
      { key: 'reason', type: 'textarea' },
      { key: 'to', type: 'text', required: false }
    ]
  },
  { id: 'summary', category: 'office', icon: 'doc',
    fields: [
      { key: 'period', type: 'text' },
      { key: 'role', type: 'text' },
      { key: 'result', type: 'textarea' },
      { key: 'lack', type: 'textarea', required: false },
      { key: 'plan', type: 'textarea', required: false }
    ]
  },
  { id: 'moments', category: 'marketing', icon: 'sparkle',
    fields: [
      { key: 'topic', type: 'text' },
      { key: 'tone', type: 'select' },
      { key: 'size', type: 'select', def: 1 },
      { key: 'words', type: 'text', required: false }
    ]
  },
  { id: 'ptitle', category: 'marketing', icon: 'sparkle',
    fields: [
      { key: 'product', type: 'text' },
      { key: 'feature', type: 'textarea' },
      { key: 'platform', type: 'select' },
      { key: 'crowd', type: 'text', required: false }
    ]
  },
  { id: 'video', category: 'marketing', icon: 'sparkle',
    fields: [
      { key: 'topic', type: 'text' },
      { key: 'time', type: 'select', def: 1 },
      { key: 'point', type: 'textarea' },
      { key: 'audience', type: 'text', required: false }
    ]
  },
  { id: 'translate', category: 'language', icon: 'type',
    fields: [
      { key: 'text', type: 'textarea' },
      { key: 'dir', type: 'select' },
      { key: 'scene', type: 'text', required: false }
    ]
  },
  { id: 'polish', category: 'language', icon: 'type',
    fields: [
      { key: 'text', type: 'textarea' },
      { key: 'goal', type: 'select' },
      { key: 'keep', type: 'text', required: false }
    ]
  }
];

const trim = (v) => String((v === undefined || v === null) ? '' : v).trim();

// 把模板结构变成界面和测试用的模板对象：文字字段读取时才取词
function build(def) {
  const key = (k) => `tpl.${def.id}.${k}`;
  const fields = def.fields.map((f) => {
    const o = { key: f.key, type: f.type, required: f.required !== false };
    Object.defineProperty(o, 'label', { enumerable: true, get: () => t(key('f.' + f.key + '.label')) });
    Object.defineProperty(o, 'placeholder', { enumerable: true, get: () => (f.type === 'select' ? '' : t(key('f.' + f.key + '.ph'))) });
    if (f.type === 'select') Object.defineProperty(o, 'options', { enumerable: true, get: () => t(key('opts.' + f.key)) });
    return o;
  });
  // 取字段值：空值用缺省（select 用默认选项，个别 text 用语言包 fb，其余用「无」）
  const value = (values, f, raw) => {
    const s = trim(values && values[f.key]);
    if (s) return s;
    if (f.type === 'select') return t(key('opts.' + f.key))[raw.def || 0];
    if ((def.fb || []).includes(f.key)) return t(key('fb.' + f.key));
    return t('tpl.none');
  };
  const tpl = { id: def.id, icon: def.icon, categoryKey: def.category, fields };
  Object.defineProperty(tpl, 'name', { enumerable: true, get: () => t(key('name')) });
  Object.defineProperty(tpl, 'category', { enumerable: true, get: () => t('copy.categories.' + def.category) });
  Object.defineProperty(tpl, 'desc', { enumerable: true, get: () => t(key('desc')) });
  tpl.buildPrompt = (values) => {
    const params = {};
    def.fields.forEach((raw, i) => { params[raw.key] = value(values, fields[i], raw); });
    return t(key('prompt'), params);
  };
  return tpl;
}

const TEMPLATES = MODEL.map(build);

// 分类 key：office / marketing / language，显示名在 locales 的 copy.categories
const CATEGORY_KEYS = ['office', 'marketing', 'language'];
// 分类显示名：按当前语言现取，兼容旧代码按显示名遍历或比较
const CATEGORIES = [];
CATEGORY_KEYS.forEach((k, i) => {
  Object.defineProperty(CATEGORIES, i, { enumerable: true, get: () => t('copy.categories.' + k) });
});
CATEGORIES.length = CATEGORY_KEYS.length;

// 生成温度：按模板类型给默认值，不跟随设置页的「对话参数」（那个滑块对话页也会改）。
// 办公文书要稳定、不编造，取 0.5；营销文案需要多几种说法，取 0.9；
// 翻译要忠实原文，取 0.3；润色在保留原意的前提下改写，取 0.5。其他情况 0.7。
const DEFAULT_TEMPERATURE = 0.7;
const CATEGORY_TEMPERATURE = { office: 0.5, marketing: 0.9, language: 0.5 };
const TEMPLATE_TEMPERATURE = { translate: 0.3 };
TEMPLATES.forEach((x) => {
  const own = TEMPLATE_TEMPERATURE[x.id];
  const cat = CATEGORY_TEMPERATURE[x.categoryKey];
  x.temperature = own !== undefined ? own : cat !== undefined ? cat : DEFAULT_TEMPERATURE;
});

const getTemplate = (id) => TEMPLATES.find((x) => x.id === id) || null;

module.exports = { TEMPLATES, CATEGORY_KEYS, CATEGORIES, getTemplate, DEFAULT_TEMPERATURE };
