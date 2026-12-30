/* 数据与设置页:主题、JSON 备份导入导出、演示数据、清空、关于 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t;
  // 上次备份时间:中文界面保持原来的 toLocaleString('zh-CN');英文界面写 2026-12-30 15:04,与工具里其他日期一致
  function fmtTime(ms) {
    var d = new Date(ms);
    if (Core.I18N.getLang() !== 'en') return d.toLocaleString('zh-CN');
    return t('fmt.dateTime', { date: Core.fmtDate(d), time: Core.pad(d.getHours()) + ':' + Core.pad(d.getMinutes()) });
  }
  root.PMPages = root.PMPages || {};

  // 载入演示数据(设置页和首页空状态共用):覆盖前确认
  function loadDemo() {
    var store = PMApp.store;
    return PMUI.confirm({ title: t('c.loadDemo'), message: t('data.demoMsg'), danger: true, okText: t('data.demoOk') }).then(function (ok) {
      if (!ok) return;
      // 按当前界面语言载入中文版或英文版演示数据(都是假数据)
      var demo = Core.demoData(PMApp.today().slice(0, 7), Core.I18N.getLang()); demo.meta.theme = store.get().meta.theme;
      var r = store.replaceAll(demo); if (!r.ok) throw new Error(r.errors.join(t('c.sep2')));
      PMUI.toast(t('data.demoLoaded'), 'success'); PMApp.refresh();
    });
  }

  root.PMPages.data = {
    loadDemo: loadDemo,
    render: function (view) {
      var store = PMApp.store, d = store.get(), st = store.state();
      view.appendChild(h('h2', { class: 'page-title' }, t('data.title')));
      var grid = h('div', { class: 'grid' });

      // 状态
      var last = d.meta.lastBackupAt ? fmtTime(d.meta.lastBackupAt) : t('data.never');
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, t('data.status')),
        h('div', { class: 'kv' }, h('span', null, t('data.storage')), h('b', null, st.mode === 'local' ? t('data.local') : t('data.memory'))),
        h('div', { class: 'kv' }, h('span', null, t('data.lastBackup')), h('b', null, last)),
        h('div', { class: 'kv' }, h('span', null, t('data.counts')), h('b', null, d.staff.length + ' / ' + d.boxes.length + ' / ' + Object.keys(d.inspection.records).length)),
        h('p', { class: 'muted' }, t('data.localNote'))));

      // 主题
      var sel = h('select', { class: 'input', 'aria-label': t('data.theme') });
      ['auto', 'light', 'dark'].forEach(function (o) { sel.appendChild(h('option', { value: o, selected: o === (d.meta.theme || 'auto') }, t('theme.' + o))); });
      sel.addEventListener('change', function () { PMApp.setTheme(sel.value); });
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, t('data.theme')), PMUI.field(t('data.themeField'), sel)));

      // 备份与导入
      var file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': t('data.backupFile') });
      var msg = h('div');
      var imp = PMUI.button(t('data.import'), {}, function () {
        PMUI.clear(msg);
        var f = file.files && file.files[0];
        if (!f) { PMUI.toast(t('data.chooseFirst'), 'error'); return; }
        msg.appendChild(PMUI.loadingBlock(t('data.checking')));
        return PMUI.readFile(f, true).then(function (text) {
          var obj; try { obj = JSON.parse(text); } catch (e) { throw new Error(t('data.badJson')); }
          var v = Core.validateBackup(obj);
          if (!v.ok) {
            PMUI.clear(msg);
            var ul = h('ul', { class: 'errlist' }); v.errors.forEach(function (e) { ul.appendChild(h('li', null, e)); });
            if (v.total > v.errors.length) ul.appendChild(h('li', null, t('data.moreErr', { n: v.total - v.errors.length })));
            msg.appendChild(h('p', { class: 'state-error' }, t('data.checkFail'))); msg.appendChild(ul); return;
          }
          PMUI.clear(msg);
          return PMUI.confirm({ title: t('data.importTitle'), message: t('data.importMsg', { staff: obj.staff.length, boxes: obj.boxes.length }), danger: true, okText: t('data.importOk') }).then(function (ok) {
            if (!ok) return;
            var r = store.replaceAll(obj, { fromBackupFile: true });
            if (!r.ok) throw new Error(r.errors.join(t('c.sep2')));
            PMUI.toast(t('data.imported'), 'success'); PMApp.refresh();
          });
        }).catch(function (e) { PMUI.clear(msg); msg.appendChild(PMUI.errorBlock(e.message || String(e))); });
      });
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, t('data.backupTitle')),
        h('p', { class: 'muted' }, t('data.backupNote')),
        h('div', { class: 'edit-row' }, PMUI.button(t('data.export'), { cls: 'btn-primary' }, function () { PMApp.exportBackup(); })),
        PMUI.field(t('data.backupFile'), file), h('div', { class: 'edit-row' }, imp), msg));

      // 演示数据与清空
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, t('data.demoClear')),
        h('p', { class: 'muted' }, t('data.demoNote')),
        h('div', { class: 'edit-row' },
          PMUI.button(t('c.loadDemo'), {}, loadDemo),
          PMUI.button(t('data.clearAll'), { cls: 'btn-danger' }, function () {
            return PMUI.confirm({ title: t('data.clearAll'), message: t('data.clearMsg'), danger: true, okText: t('data.clearOk'), requireText: t('data.clearWord') }).then(function (ok) {
              if (!ok) return;
              var r = store.clearAll(); if (!r.ok) throw new Error(r.errors.join(t('c.sep2')));
              PMUI.toast(t('data.cleared'), 'success'); PMApp.refresh();
            });
          }))));

      // 关于
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, t('data.about')),
        h('p', null, t('data.aboutText')),
        h('p', { class: 'muted' }, t('data.aboutLib'))));
      view.appendChild(grid);
    }
  };
})(window);
