/* 横向标签栏滚动增强（无依赖）。
   - 触摸：原生 overflow-x 滚动（CSS 里加 -webkit-overflow-scrolling 与 touch-action，兼容旧 WebKit / 微信内置浏览器）。
   - 鼠标：竖向滚轮转为横向滚动；按住拖动可滚动，拖动后不会误触标签。
   - 两端渐隐提示还有内容（.hs-left / .hs-right）。
   - HScroll.reveal(bar, tab)：把当前标签滚到可见位置（居中）。
   Horizontal tab-bar scrolling helper: native touch scrolling, wheel and drag for mouse users,
   edge fades, and reveal() to bring the active tab into view. */
(function (root) {
  'use strict';
  function overflowing(bar) { return bar.scrollWidth > bar.clientWidth + 1; }
  function update(bar) {
    var max = bar.scrollWidth - bar.clientWidth;
    bar.classList.toggle('hs-left', overflowing(bar) && bar.scrollLeft > 2);
    bar.classList.toggle('hs-right', overflowing(bar) && bar.scrollLeft < max - 2);
  }
  function reveal(bar, tab) {
    if (!bar || !tab || !overflowing(bar)) return;
    var br = bar.getBoundingClientRect(), tr = tab.getBoundingClientRect();
    if (tr.left < br.left + 1 || tr.right > br.right - 1) {
      bar.scrollLeft += (tr.left + tr.width / 2) - (br.left + br.width / 2);
    }
    update(bar);
  }
  function enable(bar) {
    if (!bar || bar.__hs) return;
    bar.__hs = true;
    bar.classList.add('hscroll');
    // 竖向滚轮 → 横向（只在确实能横向滚、且还没到头时接管，避免卡住页面滚动）
    bar.addEventListener('wheel', function (e) {
      if (!overflowing(bar) || e.ctrlKey) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      var before = bar.scrollLeft;
      bar.scrollLeft += e.deltaY;
      if (bar.scrollLeft !== before) e.preventDefault();
    }, { passive: false });
    // 鼠标拖动
    var down = null, dragged = false;
    bar.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !overflowing(bar)) return;
      down = { x: e.clientX, left: bar.scrollLeft }; dragged = false;
    });
    root.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x;
      if (!dragged && Math.abs(dx) > 6) { dragged = true; bar.classList.add('hs-drag'); }
      if (dragged) bar.scrollLeft = down.left - dx;
    });
    root.addEventListener('pointerup', function () {
      if (!down) return;
      down = null; bar.classList.remove('hs-drag');
      if (dragged) setTimeout(function () { dragged = false; }, 0);
    });
    // 拖动结束时浏览器会补发 click，拦掉，避免误切换标签
    bar.addEventListener('click', function (e) { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
    bar.addEventListener('scroll', function () { update(bar); }, { passive: true });
    root.addEventListener('resize', function () { update(bar); });
    update(bar);
  }
  root.HScroll = { enable: enable, reveal: reveal, update: update };
})(typeof window !== 'undefined' ? window : this);
