/* 应用入口:存储初始化、哈希路由、主题、语言、顶部提示 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, I18N = root.I18N, t = I18N.t;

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
    var name = t('file.backup', { date: Core.fmtDate(new Date()).replace(/-/g, '') });
    var at = Date.now();
    PMUI.download(new Blob([store.exportJSON()], { type: 'application/json' }), name);
    pendingBackup = { at: at, name: name };
    renderNotice();
    PMUI.toast(t('notice.downloaded', { name: name }), 'success');
  };
  App.confirmBackup = function () {
    if (!pendingBackup) return;
    var at = pendingBackup.at; pendingBackup = null;
    store.markBackedUp(at); // 会触发重绘提示条
    PMUI.toast(t('notice.recorded'), 'success');
    if (current === 'data') App.refresh();
  };
  App.pendingBackup = function () { return pendingBackup; };

  /* ---------- 主题 ---------- */
  // 三态:跟随系统 / 浅色 / 深色。偏好仍存在原来的 meta.theme(auto|light|dark),数据格式不变。
  // <html data-theme> 始终写解析后的 light / dark(防闪烁脚本在 <head> 里先写一次),跟随系统时监听系统切换。
  var THEMES = ['auto', 'light', 'dark'];
  var darkMq = null;
  try { darkMq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) { darkMq = null; }
  function themePref() { var p = store.get().meta.theme; return THEMES.indexOf(p) >= 0 ? p : 'auto'; }
  function applyTheme() {
    var p = themePref();
    var resolved = p === 'auto' ? (darkMq && darkMq.matches ? 'dark' : 'light') : p;
    document.documentElement.setAttribute('data-theme', resolved);
    var b = document.getElementById('theme-btn');
    var name = t('theme.' + p);
    // "主题:" 前缀单独一段:窄屏上隐藏前缀、改用图标(css),按钮文字仍是完整的"主题:浅色"
    PMUI.clear(b).appendChild(h('span', { class: 'theme-pre' }, t('theme.pre')));
    b.appendChild(document.createTextNode(name));
    b.setAttribute('aria-label', p === 'auto' ? t('theme.ariaAuto', { name: name, mode: t('theme.' + resolved) }) : t('theme.aria', { name: name }));
    b.title = t('theme.title');
  }
  if (darkMq) {
    var onSys = function () { if (themePref() === 'auto') applyTheme(); };
    if (darkMq.addEventListener) darkMq.addEventListener('change', onSys); else if (darkMq.addListener) darkMq.addListener(onSys);
  }
  App.setTheme = function (t) { store.update(function (d) { d.meta.theme = t; }); };
  PMUI.guard(document.getElementById('theme-btn'), function () {
    App.setTheme(THEMES[(THEMES.indexOf(themePref()) + 1) % 3]);
    if (current === 'data') App.refresh(); // 让设置页的主题下拉框同步
  });

  /* ---------- 语言 ---------- */
  // 切换后立即重绘:静态文字(data-i18n*)、主题按钮、提示条、当前页面;不刷新页面。
  // 打开着的弹窗保留原来的文字和输入(弹窗遮住了顶栏,一般不会在弹窗里切换)。
  function applyLang() {
    I18N.apply();
    var b = document.getElementById('lang-btn');
    b.textContent = t('lang.toggle'); b.setAttribute('aria-label', t('lang.toggleAria'));
    b.setAttribute('lang', I18N.getLang() === 'zh' ? 'en' : 'zh-CN'); // 按钮文字是目标语言
  }
  App.setLang = function (l) {
    I18N.setLang(l); // 存储失败时本次仍然生效
    applyLang(); applyTheme(); renderNotice();
    App.refresh();
  };
  PMUI.guard(document.getElementById('lang-btn'), function () {
    App.setLang(I18N.getLang() === 'zh' ? 'en' : 'zh');
    PMUI.toast(t('lang.switched'), 'info');
  });

  /* ---------- 顶部提示条 ---------- */
  function renderNotice() {
    var box = PMUI.clear(document.getElementById('notice'));
    var st = store.state();
    if (st.error) box.appendChild(h('div', { class: 'notice error', role: 'alert' }, h('span', { class: 'grow' }, st.errorKey ? t(st.errorKey, st.errorVars) : st.error)));
    if (pendingBackup) {
      box.appendChild(h('div', { class: 'notice', role: 'status' },
        h('span', { class: 'grow' }, t('notice.pending', { name: pendingBackup.name })),
        PMUI.button(t('notice.confirm'), { cls: 'btn-primary btn-sm' }, App.confirmBackup),
        PMUI.button(t('notice.later'), { cls: 'btn-sm' }, function () { pendingBackup = null; snoozed = true; renderNotice(); })));
      return;
    }
    if (!snoozed && store.needReminder()) {
      box.appendChild(h('div', { class: 'notice', role: 'status' },
        h('span', { class: 'grow' }, t('notice.remind', { days: Core.BACKUP_DAYS })),
        PMUI.button(t('notice.exportNow'), { cls: 'btn-primary btn-sm' }, App.exportBackup),
        PMUI.button(t('notice.remindLater'), { cls: 'btn-sm' }, function () { snoozed = true; renderNotice(); })));
    }
  }

  /* ---------- 路由 ---------- */
  function routeName() { return (location.hash.replace(/^#\/?/, '').split('?')[0]) || ''; }
  function markNav(name) {
    Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) {
      var on = a.getAttribute('data-route') === name;
      a.classList.toggle('active', on);
      if (on) { a.setAttribute('aria-current', 'page'); if (window.HScroll) window.HScroll.reveal(document.getElementById('nav'), a); } else a.removeAttribute('aria-current');
    });
  }
  function draw(name) {
    var page = App.pages[name];
    PMUI.clear(view);
    if (!page) { view.appendChild(PMUI.emptyBlock(t('app.notFound'))); return; }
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
    if (store.state().mode !== 'local') { PMUI.toast(t('app.otherTabMemory'), 'error'); return; }
    store.reload(); App.refresh();
    PMUI.toast(t('app.otherTab'), 'info');
  });
  // 顶部导航:手机横向滑动、鼠标滚轮与拖动、两端渐隐;切换页面时当前标签滚入可见
  if (window.HScroll) window.HScroll.enable(document.getElementById('nav'));
  window.addEventListener('hashchange', goto);
  applyLang(); applyTheme(); renderNotice(); goto();
})(window);
