// 单位换算（纯函数）：长度、重量、温度
// 长度、重量用「比例」换算到基准单位（米、千克）；温度单独处理。

const CATEGORIES = [
  {
    id: 'length', name: '长度', base: 'm',
    units: [
      { id: 'mm', name: '毫米', f: 0.001 }, { id: 'cm', name: '厘米', f: 0.01 }, { id: 'm', name: '米', f: 1 },
      { id: 'km', name: '千米', f: 1000 }, { id: 'in', name: '英寸', f: 0.0254 }, { id: 'ft', name: '英尺', f: 0.3048 },
      { id: 'yd', name: '码', f: 0.9144 }, { id: 'mi', name: '英里', f: 1609.344 },
      { id: 'chi', name: '市尺', f: 1 / 3 }, { id: 'li', name: '市里', f: 500 }
    ]
  },
  {
    id: 'weight', name: '重量', base: 'kg',
    units: [
      { id: 'mg', name: '毫克', f: 1e-6 }, { id: 'g', name: '克', f: 0.001 }, { id: 'kg', name: '千克', f: 1 },
      { id: 't', name: '吨', f: 1000 }, { id: 'jin', name: '斤', f: 0.5 }, { id: 'liang', name: '两', f: 0.05 },
      { id: 'lb', name: '磅', f: 0.45359237 }, { id: 'oz', name: '盎司', f: 0.028349523125 }
    ]
  },
  {
    id: 'temperature', name: '温度', base: 'C',
    units: [{ id: 'C', name: '摄氏度 ℃' }, { id: 'F', name: '华氏度 ℉' }, { id: 'K', name: '开尔文 K' }]
  }
];

const getCategory = (id) => CATEGORIES.find((c) => c.id === id);

// 解析输入的数字：允许负号、小数点、科学计数法；其他一律报错
function parseNumber(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return { ok: false, empty: true, message: '请输入数字' };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return { ok: false, message: '只能输入数字，例如 12.5 或 -3' };
  const n = Number(s);
  if (!Number.isFinite(n)) return { ok: false, message: '数字太大了' };
  return { ok: true, value: n };
}

// 去掉浮点误差并避免多余的 0：保留 12 位有效数字
function formatNumber(n) {
  if (n === 0 || Object.is(n, -0)) return '0';
  return String(Number(n.toPrecision(12)));
}

const toCelsius = { C: (v) => v, F: (v) => (v - 32) * 5 / 9, K: (v) => v - 273.15 };
const fromCelsius = { C: (v) => v, F: (v) => v * 9 / 5 + 32, K: (v) => v + 273.15 };

// 换算数值：返回 { ok, value } 或 { ok:false, message }
function convert(categoryId, from, to, value) {
  const cat = getCategory(categoryId);
  if (!cat) return { ok: false, message: '请选择换算类型' };
  const a = cat.units.find((u) => u.id === from);
  const b = cat.units.find((u) => u.id === to);
  if (!a || !b) return { ok: false, message: '请选择单位' };
  if (cat.id === 'temperature') {
    const c = toCelsius[from](value);
    if (c < -273.15 - 1e-9) return { ok: false, message: '温度不能低于绝对零度（-273.15℃）' };
    return { ok: true, value: fromCelsius[to](c) };
  }
  return { ok: true, value: value * a.f / b.f };
}

// 文本入口：输入文本 -> 输出文本
function convertText(categoryId, from, to, text) {
  const p = parseNumber(text);
  if (!p.ok) return p;
  const r = convert(categoryId, from, to, p.value);
  return r.ok ? { ok: true, text: formatNumber(r.value) } : r;
}

module.exports = { CATEGORIES, getCategory, parseNumber, formatNumber, convert, convertText };
