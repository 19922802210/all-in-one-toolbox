// Frankfurter v1 supplies a dated EUR-base snapshot; cross-rates use that same snapshot.
const CURRENCIES = [
  {id:'CNY', name:'CNY 人民币'}, {id:'USD', name:'USD 美元'}, {id:'EUR', name:'EUR 欧元'},
  {id:'JPY', name:'JPY 日元'}, {id:'HKD', name:'HKD 港元'}, {id:'GBP', name:'GBP 英镑'},
  {id:'AUD', name:'AUD 澳元'}, {id:'CAD', name:'CAD 加元'}, {id:'CHF', name:'CHF 瑞士法郎'},
  {id:'SGD', name:'SGD 新加坡元'}, {id:'KRW', name:'KRW 韩元'}, {id:'NZD', name:'NZD 新西兰元'}
];
function snapshot(data) {
  if (!data || data.base !== 'EUR' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date || '') || !data.rates || typeof data.rates !== 'object') return null;
  const parsed = new Date(data.date + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== data.date) return null;
  const rates = { EUR: 1 };
  for (const c of CURRENCIES) {
    if (c.id === 'EUR') continue;
    const n = data.rates[c.id];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) rates[c.id] = n;
  }
  if (Object.keys(rates).length < 2) return null;
  return {base:'EUR', date:data.date, rates};
}
function convert(amount, from, to, rates) {
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(String(amount))) return null;
  const n = Number(amount), a = rates && rates[from], b = rates && rates[to];
  if (!Number.isFinite(n) || !Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return null;
  const value = n * b / a;
  return Number.isFinite(value) ? String(Number(value.toPrecision(10))) : null;
}
module.exports = { CURRENCIES, snapshot, convert };
