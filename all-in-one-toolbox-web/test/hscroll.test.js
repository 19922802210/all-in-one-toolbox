// 横向标签栏回归测试（2026-12 实机 BUG：手机上标签栏不能左右滑动）
// Regression test: the horizontal tab bar must scroll on touch, mouse wheel and drag, and reveal the active tab.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const CSS = () => read('index.html');
const JS = () => read('index.html').match(/<script id="hscroll">([\s\S]*?)<\/script>/)[1];
const WIRE = () => read('index.html').match(/<script id="ui">([\s\S]*?)<\/script>/)[1];

test('标签栏 CSS：可横向滚动、触摸可滑、滚动条隐藏但可滑 / tab bar CSS', () => {
  const css = CSS();
  assert.match(css, /hscroll[^{]*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /-webkit-overflow-scrolling:\s*touch/);
  assert.match(css, /touch-action:\s*pan-x pan-y/);
  assert.match(css, /scrollbar-width:\s*none/);
  assert.match(css, /hscroll::-webkit-scrollbar\s*\{\s*display:\s*none/);
  assert.match(css, /hscroll > \*\s*\{\s*flex:\s*0 0 auto/);
});

test('标签栏 JS：启用滚动增强，并在切换时把当前标签滚入可见 / wiring', () => {
  const src = WIRE();
  assert.match(src, /HScroll\.enable\(/);
  assert.match(src, /HScroll\.reveal\(/);
});

test('HScroll：竖向滚轮转横向、reveal 居中当前标签、拖动后拦截误点 / behaviour', () => {
  const listeners = {}; const winL = {};
  const bar = {
    scrollWidth: 900, clientWidth: 300, scrollLeft: 0, __cls: new Set(),
    classList: { add(c) { bar.__cls.add(c); }, remove(c) { bar.__cls.delete(c); }, toggle(c, on) { if (on) bar.__cls.add(c); else bar.__cls.delete(c); } },
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    getBoundingClientRect() { return { left: 0, right: 300, width: 300 }; },
  };
  const win = { addEventListener(t, f) { (winL[t] = winL[t] || []).push(f); } };
  vm.runInNewContext(JS(), { window: win, setTimeout: (f) => f() });
  const H = win.HScroll;
  H.enable(bar);
  assert.ok(bar.__cls.has('hscroll'));
  assert.ok(bar.__cls.has('hs-right'), '右侧还有内容时显示渐隐');
  let prevented = false;
  listeners.wheel[0]({ deltaY: 120, deltaX: 0, ctrlKey: false, preventDefault() { prevented = true; } });
  assert.strictEqual(bar.scrollLeft, 120); assert.ok(prevented);
  bar.scrollLeft = 0;
  H.reveal(bar, { getBoundingClientRect() { return { left: 800, right: 860, width: 60 }; } });
  assert.strictEqual(bar.scrollLeft, 680, '最后一个标签居中');
  bar.scrollLeft = 0;
  listeners.pointerdown[0]({ pointerType: 'mouse', button: 0, clientX: 200 });
  winL.pointermove[0]({ clientX: 100 });
  assert.strictEqual(bar.scrollLeft, 100, '拖动滚动');
  let stopped = false;
  listeners.click[0]({ preventDefault() {}, stopPropagation() { stopped = true; } });
  assert.ok(stopped, '拖动中的点击被拦截');
  bar.scrollWidth = 300;
  prevented = false; bar.scrollLeft = 0;
  listeners.wheel[0]({ deltaY: 120, deltaX: 0, preventDefault() { prevented = true; } });
  assert.ok(!prevented, '不溢出时不接管滚轮');
});
