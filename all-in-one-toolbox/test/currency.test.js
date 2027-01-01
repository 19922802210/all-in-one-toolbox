const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../pages/tools/currency/logic');
const { VISIBLE_TOOLS } = require('../config/tools');
const sample = {base:'EUR', date:'2026-12-31', rates:{CNY:7, USD:1.1, JPY:160, HKD:8.5}};

test('汇率验证及跨币种计算，拒绝无效与缺失数据', () => {
  const s = L.snapshot(sample);
  assert.equal(s.rates.EUR, 1);
  assert.equal(L.convert('70','CNY','EUR',s.rates), '10');
  assert.equal(L.convert('70','CNY','USD',s.rates), '11');
  assert.equal(L.convert('abc','CNY','USD',s.rates), null);
  assert.equal(L.convert('1','CNY','GBP',s.rates), null);
  assert.equal(L.snapshot({base:'USD',date:'2026-12-31',rates:{USD:1}}), null);
  assert.equal(L.snapshot({base:'EUR',date:'wrong',rates:{USD:1}}), null);
  assert.equal(L.snapshot({base:'EUR',date:'2026-02-30',rates:{USD:1}}), null);
  assert.equal(L.snapshot({base:'EUR',date:'2026-12-31',rates:{USD:-1}}), null);
});

test('工具箱只显示三项，旧工具代码与文案工坊仍保留', () => {
  assert.deepEqual(VISIBLE_TOOLS.map((t)=>t.id), ['unit','wordcount','currency']);
  const app = JSON.parse(fs.readFileSync(path.join(__dirname,'../app.json')));
  assert.ok(app.pages.includes('pages/tools/base64/index'));
  assert.ok(app.pages.includes('pages/copy/index'));
  assert.ok(app.pages.includes('pages/tools/currency/index'));
});

function page() {
  const store = new Map(); let network = 'success', pending;
  const app = {globalData:{theme:'light'},themeListeners:[],refreshTheme(){return 'light';}};
  global.getApp = () => app;
  global.wx = {
    getStorageSync:k=>store.has(k)?store.get(k):'', setStorageSync:(k,v)=>store.set(k,v),
    removeStorageSync:k=>store.delete(k), getStorageInfoSync:()=>({keys:[...store.keys()]}),
    onAppHide(){}, offAppHide(){}, setNavigationBarColor(){}, setBackgroundColor(){}, setBackgroundTextStyle(){},
    request(o){ pending=o; if(network==='success') o.success({statusCode:200,data:sample}); else o.fail({}); o.complete(); }
  };
  let def; global.Page = d=>{def=d;};
  delete require.cache[require.resolve('../pages/tools/currency/index')];
  require('../pages/tools/currency/index');
  const inst = Object.assign({},def,{data:JSON.parse(JSON.stringify(def.data)),setData(p){Object.assign(this.data,p);},selectComponent(){return null;}});
  return {inst,store,setNetwork:v=>network=v,getRequest:()=>pending};
}
function cleanup() { delete global.Page; delete global.wx; delete global.getApp; }

test('联网保存并显示日期、同时换算，离线继续使用缓存', () => {
  const {inst,setNetwork,getRequest} = page();
  inst.onLoad({});
  assert.equal(getRequest().url, 'https://api.frankfurter.dev/v1/latest');
  assert.equal(inst.data.date,'2026-12-31');
  assert.equal(inst.data.rows.length,4);
  assert.equal(inst.data.rows[1].value, String(Number((1/7).toPrecision(10))));
  inst.onInput({detail:{value:'70'}});
  assert.equal(inst.data.rows[1].value,'10');
  inst.onPickTarget({currentTarget:{dataset:{row:0}},detail:{value:'2'}});
  assert.equal(inst.data.rows[0].value,'10');
  setNetwork('fail'); inst.onRefresh();
  assert.equal(inst.data.source,'离线缓存');
  assert.match(inst.data.error,/缓存/);
  assert.equal(inst.data.date,'2026-12-31');
  cleanup();
});

test('首次离线无虚构汇率', () => {
  const {inst,setNetwork} = page(); setNetwork('fail'); inst.onLoad({});
  assert.equal(inst.data.date,'');
  assert.match(inst.data.error,/暂无汇率/);
  assert.equal(inst.data.rows.length, 4);
  assert.ok(inst.data.rows.every(r=>r.value===null));
  cleanup();
});

test('两种换算使用相同布局；表情、尺寸说明和 Base64 保留', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  assert.match(read('pages/tools/unit/index.wxss'), /convert\.wxss/);
  assert.match(read('pages/tools/currency/index.wxss'), /convert\.wxss/);
  assert.match(read('pages/tools/currency/index.wxml'), /type="digit"/);
  assert.match(read('pages/chat/index.wxml'), /emoji-grid/);
  assert.match(read('pages/image/index.wxml'), /bindtap="onSizeHelp"/);
  assert.match(read('pages/tools/base64/index.wxss'), /flex-wrap:\s*wrap/);
});

test('重启后从持久缓存恢复日期和结果', () => {
  const {inst,store,setNetwork} = page();
  store.set('dl:fx:frankfurter-v1', sample);
  setNetwork('fail'); inst.onLoad({});
  assert.equal(inst.data.date, sample.date);
  assert.equal(inst.data.source, '离线缓存');
  assert.equal(inst.data.rows[1].value, String(Number((1/7).toPrecision(10))));
  cleanup();
});
