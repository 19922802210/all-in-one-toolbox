/* 数据与设置页:主题、JSON 备份导入导出、演示数据、清空、关于 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};

  // 载入演示数据(设置页和首页空状态共用):覆盖前确认
  function loadDemo() {
    var store = PMApp.store;
    return PMUI.confirm({ title: '载入演示数据', message: '载入演示数据会覆盖当前全部数据(人员、排班、考勤微调、档案盒、抽查记录),无法恢复。\n建议先导出备份。', danger: true, okText: '覆盖载入' }).then(function (ok) {
      if (!ok) return;
      var demo = Core.demoData(PMApp.today().slice(0, 7)); demo.meta.theme = store.get().meta.theme;
      var r = store.replaceAll(demo); if (!r.ok) throw new Error(r.errors.join(';'));
      PMUI.toast('已载入演示数据', 'success'); PMApp.refresh();
    });
  }

  root.PMPages.data = {
    loadDemo: loadDemo,
    render: function (view) {
      var store = PMApp.store, d = store.get(), st = store.state();
      view.appendChild(h('h2', { class: 'page-title' }, '数据与设置'));
      var grid = h('div', { class: 'grid' });

      // 状态
      var last = d.meta.lastBackupAt ? new Date(d.meta.lastBackupAt).toLocaleString('zh-CN') : '从未备份';
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, '数据状态'),
        h('div', { class: 'kv' }, h('span', null, '存储方式'), h('b', null, st.mode === 'local' ? '浏览器本地存储' : '内存模式(刷新会丢失)')),
        h('div', { class: 'kv' }, h('span', null, '上次备份'), h('b', null, last)),
        h('div', { class: 'kv' }, h('span', null, '人员 / 档案盒 / 抽查天数'), h('b', null, d.staff.length + ' / ' + d.boxes.length + ' / ' + Object.keys(d.inspection.records).length)),
        h('p', { class: 'muted' }, '数据只保存在本机这个浏览器里,换电脑、清理浏览器数据都会丢,请定期导出备份。')));

      // 主题
      var sel = h('select', { class: 'input', 'aria-label': '主题' });
      [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].forEach(function (o) { sel.appendChild(h('option', { value: o[0], selected: o[0] === (d.meta.theme || 'auto') }, o[1])); });
      sel.addEventListener('change', function () { PMApp.setTheme(sel.value); });
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, '主题'), PMUI.field('显示主题', sel)));

      // 备份与导入
      var file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': '选择备份文件' });
      var msg = h('div');
      var imp = PMUI.button('校验并导入', {}, function () {
        PMUI.clear(msg);
        var f = file.files && file.files[0];
        if (!f) { PMUI.toast('请先选择备份文件', 'error'); return; }
        msg.appendChild(PMUI.loadingBlock('校验中…'));
        return PMUI.readFile(f, true).then(function (text) {
          var obj; try { obj = JSON.parse(text); } catch (e) { throw new Error('文件不是有效的 JSON'); }
          var v = Core.validateBackup(obj);
          if (!v.ok) {
            PMUI.clear(msg);
            var ul = h('ul', { class: 'errlist' }); v.errors.forEach(function (e) { ul.appendChild(h('li', null, e)); });
            if (v.total > v.errors.length) ul.appendChild(h('li', null, '…另有 ' + (v.total - v.errors.length) + ' 处问题'));
            msg.appendChild(h('p', { class: 'state-error' }, '校验未通过,现有数据没有改动:')); msg.appendChild(ul); return;
          }
          PMUI.clear(msg);
          return PMUI.confirm({ title: '导入备份', message: '校验通过。导入会用备份文件(' + obj.staff.length + ' 名人员、' + obj.boxes.length + ' 个档案盒)覆盖当前全部数据,无法恢复。\n建议先导出一份当前备份。', danger: true, okText: '覆盖导入' }).then(function (ok) {
            if (!ok) return;
            var r = store.replaceAll(obj, { fromBackupFile: true });
            if (!r.ok) throw new Error(r.errors.join(';'));
            PMUI.toast('导入成功', 'success'); PMApp.refresh();
          });
        }).catch(function (e) { PMUI.clear(msg); msg.appendChild(PMUI.errorBlock(e.message || String(e))); });
      });
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, '备份与恢复'),
        h('p', { class: 'muted' }, '导出的 JSON 包含全部数据。导入前会先校验格式与版本,不合格的文件不会改动现有数据。'),
        h('div', { class: 'edit-row' }, PMUI.button('导出备份(JSON)', { cls: 'btn-primary' }, function () { PMApp.exportBackup(); })),
        PMUI.field('选择备份文件', file), h('div', { class: 'edit-row' }, imp), msg));

      // 演示数据与清空
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, '演示数据与清空'),
        h('p', { class: 'muted' }, '演示数据含 张三、李四 的本月排班和 4 个示例档案盒。载入演示数据和清空都会覆盖当前全部数据。'),
        h('div', { class: 'edit-row' },
          PMUI.button('载入演示数据', {}, loadDemo),
          PMUI.button('清空全部数据', { cls: 'btn-danger' }, function () {
            return PMUI.confirm({ title: '清空全部数据', message: '将删除所有人员、排班、考勤微调、档案盒和抽查记录,无法恢复。\n建议先导出备份。', danger: true, okText: '清空', requireText: '清空' }).then(function (ok) {
              if (!ok) return;
              var r = store.clearAll(); if (!r.ok) throw new Error(r.errors.join(';'));
              PMUI.toast('已清空', 'success'); PMApp.refresh();
            });
          }))));

      // 关于
      grid.appendChild(h('div', { class: 'card' }, h('h3', null, '关于'),
        h('p', null, '商场物业办公工具台:本地网页,断网可用。'),
        h('p', { class: 'muted' }, 'Excel 读写使用 SheetJS(xlsx 0.18.5,Apache-2.0 许可证),随工具放在 lib/ 目录。')));
      view.appendChild(grid);
    }
  };
})(window);
