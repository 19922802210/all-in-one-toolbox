/* 应用入口:存储初始化、哈希路由、主题、顶部提示 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;

  var storage = null;
  try { storage = root.localStorage; storage.setItem('__pm_t', '1'); storage.removeItem('__pm_t'); } catch (e) { storage = null; }
  var store = PMStore.createStore(storage);
  var snoozed = false; // 本次打开页面期间不再提醒备份
  // R31:浏览器无法知道下载的文件是否真的保存了。导出后先记下导出时刻,在提示条里请用户确认;
  // 只有点"已确认"才记为已备份(备份时间取导出时刻,确认前的改动不算进这份备份)。
  var pendingBackup = null; // { at: 导出时刻, name: 文件名 }

  var App = { store: store, pages: root.PMPages || {} };
  root.PMApp = App;

  var view = document.getElementById('view');
  var current = '';

  /* ---------- 备份导出(首页提醒、设置页共用) ---------- */
  App.exportBackup = function () {
    var name = '商场物业工具台备份-' + Core.fmtDate(new Date()).replace(/-/g, '') + '.json';
    var at = Date.now();
    PMUI.download(new Blob([store.exportJSON()], { type: 'application/json' }), name);
    pendingBackup = { at: at, name: name };
    renderNotice();
    PMUI.toast('已下载备份文件:' + name, 'success');
  };
  App.confirmBackup = function () {
    if (!pendingBackup) return;
    var at = pendingBackup.at; pendingBackup = null;
    store.markBackedUp(at); // 会触发重绘提示条
    PMUI.toast('已记录本次备份', 'success');
    if (current === 'data') App.refresh();
  };
  App.pendingBackup = function () { return pendingBackup; };

  /* ---------- 主题 ---------- */
  // 三态:跟随系统 / 浅色 / 深色。偏好仍存在原来的 meta.theme(auto|light|dark),数据格式不变。
  // <html data-theme> 始终写解析后的 light / dark(防闪烁脚本在 <head> 里先写一次),跟随系统时监听系统切换。
  var THEME_TEXT = { auto: '主题:跟随系统', light: '主题:浅色', dark: '主题:深色' };
  var darkMq = null;
  try { darkMq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) { darkMq = null; }
  function themePref() { var t = store.get().meta.theme; return THEME_TEXT[t] ? t : 'auto'; }
  function applyTheme() {
    var t = themePref();
    var resolved = t === 'auto' ? (darkMq && darkMq.matches ? 'dark' : 'light') : t;
    document.documentElement.setAttribute('data-theme', resolved);
    var b = document.getElementById('theme-btn');
    b.textContent = THEME_TEXT[t];
    b.setAttribute('aria-label', '切换主题,当前:' + THEME_TEXT[t].slice(3) + (t === 'auto' ? '(' + (resolved === 'dark' ? '深色' : '浅色') + ')' : ''));
    b.title = '点击切换:跟随系统 → 浅色 → 深色';
  }
  if (darkMq) {
    var onSys = function () { if (themePref() === 'auto') applyTheme(); };
    if (darkMq.addEventListener) darkMq.addEventListener('change', onSys); else if (darkMq.addListener) darkMq.addListener(onSys);
  }
  App.setTheme = function (t) { store.update(function (d) { d.meta.theme = t; }); };
  PMUI.guard(document.getElementById('theme-btn'), function () {
    var order = ['auto', 'light', 'dark']; var t = themePref();
    App.setTheme(order[(order.indexOf(t) + 1) % 3]);
    if (current === 'data') App.refresh(); // 让设置页的主题下拉框同步
  });

  /* ---------- 顶部提示条 ---------- */
  function renderNotice() {
    var box = PMUI.clear(document.getElementById('notice'));
    var st = store.state();
    if (st.error) box.appendChild(h('div', { class: 'notice error', role: 'alert' }, h('span', { class: 'grow' }, st.error)));
    if (pendingBackup) {
      box.appendChild(h('div', { class: 'notice', role: 'status' },
        h('span', { class: 'grow' }, '已下载备份文件(' + pendingBackup.name + '),请确认已保存到安全位置(如 U 盘或单位网盘)。确认后才会清除备份提醒。'),
        PMUI.button('已确认', { cls: 'btn-primary btn-sm' }, App.confirmBackup),
        PMUI.button('稍后再说', { cls: 'btn-sm' }, function () { pendingBackup = null; snoozed = true; renderNotice(); })));
      return;
    }
    if (!snoozed && store.needReminder()) {
      box.appendChild(h('div', { class: 'notice', role: 'status' },
        h('span', { class: 'grow' }, '数据有改动但已超过 ' + Core.BACKUP_DAYS + ' 天没有导出备份(或从未备份),建议现在导出。'),
        PMUI.button('立即导出备份', { cls: 'btn-primary btn-sm' }, App.exportBackup),
        PMUI.button('稍后提醒', { cls: 'btn-sm' }, function () { snoozed = true; renderNotice(); })));
    }
  }

  /* ---------- 路由 ---------- */
  function routeName() { return (location.hash.replace(/^#\/?/, '').split('?')[0]) || ''; }
  function markNav(name) {
    Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) { a.classList.toggle('active', a.getAttribute('data-route') === name); });
  }
  function draw(name) {
    var page = App.pages[name];
    PMUI.clear(view);
    if (!page) { view.appendChild(PMUI.emptyBlock('没有这个页面')); return; }
    try { page.render(view); }
    catch (err) { console.error(err); PMUI.clear(view); view.appendChild(PMUI.errorBlock(err && err.message || String(err), function () { goto(); })); }
  }
  function goto() {
    var name = routeName(); current = name; markNav(name);
    PMUI.clear(view); view.appendChild(PMUI.loadingBlock());
    setTimeout(function () { if (current === name) { draw(name); window.scrollTo(0, 0); } }, 0);
  }
  // 页面内数据变化后重绘当前页(保留滚动位置)
  App.refresh = function () {
    var y = window.scrollY; draw(current); window.scrollTo(0, y);
  };
  App.today = function () { return Core.fmtDate(new Date()); };

  store.subscribe(function () { applyTheme(); renderNotice(); });

  /* ---------- 多标签页 ---------- */
  // 同一浏览器开两个标签页时,原来各自在内存里改、各自整份写盘,后写的会覆盖先写的。
  // 收到其他标签页的写入后重新读取并重绘;本页处于内存模式(写盘失败)时不自动读取,以免丢掉本页未保存的改动。
  window.addEventListener('storage', function (e) {
    if (e.key !== store.KEY || e.storageArea !== storage) return;
    if (store.state().mode !== 'local') { PMUI.toast('其他标签页修改了数据,但本页处于内存模式,未自动刷新。请先导出备份再刷新页面。', 'error'); return; }
    store.reload(); App.refresh();
    PMUI.toast('数据已在其他标签页修改,本页已同步为最新内容', 'info');
  });
  window.addEventListener('hashchange', goto);
  applyTheme(); renderNotice(); goto();
})(window);
