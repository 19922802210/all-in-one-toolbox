/* 存储模块:localStorage 读写、降级、订阅(UMD,storage 可注入便于 node 测试) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.PMStore = factory(root.PMCore);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  var KEY = 'pm_toolbox_v1';

  function createStore(storage, opts) {
    opts = opts || {};
    var now = opts.now || function () { return Date.now(); };
    var data = null, listeners = [];
    // mode: local 正常;memory 无法读写 localStorage 或数据损坏时的内存模式
    var state = { mode: 'local', error: '' };

    function persist() {
      if (state.mode !== 'local' || !storage) return true;
      try { storage.setItem(KEY, JSON.stringify(data)); return true; }
      catch (e) { state.mode = 'memory'; state.error = '写入本地存储失败(可能已满或被禁用),已切换为内存模式,刷新会丢失,请立即导出备份。'; return false; }
    }
    function load() {
      if (!storage) { state.mode = 'memory'; state.error = '当前浏览器没有可用的本地存储,数据刷新后会丢失,请及时导出备份。'; data = Core.emptyData(); return; }
      var raw = null;
      try { raw = storage.getItem(KEY); }
      catch (e) { state.mode = 'memory'; state.error = '无法读取本地存储,已使用内存模式。'; data = Core.emptyData(); return; }
      if (raw === null || raw === undefined) { data = Core.emptyData(); return; }
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { obj = null; }
      var v = obj ? Core.validateBackup(obj) : { ok: false, errors: ['存储内容不是有效 JSON'] };
      if (!v.ok) {
        // 不覆盖原始数据:进入内存模式,让用户有机会找回
        state.mode = 'memory'; state.error = '本地数据无法识别(' + v.errors[0] + '),为避免覆盖原数据已使用内存模式。可在"数据与设置"导入备份后恢复。';
        data = Core.emptyData(); return;
      }
      data = Core.normalizeData(obj);
    }
    function emit() { listeners.slice().forEach(function (f) { try { f(data); } catch (e) { if (typeof console !== 'undefined') console.error(e); } }); }

    load();
    return {
      KEY: KEY,
      get: function () { return data; },
      state: function () { return state; },
      subscribe: function (f) { listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; },
      // 修改数据:fn 直接改 data;改完写盘并记录修改时间
      update: function (fn) {
        fn(data); data.meta.lastChangeAt = now();
        var ok = persist(); emit(); return ok;
      },
      // 用校验过的备份整体替换
      replaceAll: function (obj) {
        var v = Core.validateBackup(obj);
        if (!v.ok) return { ok: false, errors: v.errors };
        data = Core.normalizeData(Core.clone(obj));
        // 导入后若之前是"数据损坏"内存模式,恢复为正常写盘
        if (storage) { state.mode = 'local'; state.error = ''; }
        data.meta.lastChangeAt = now(); data.meta.lastBackupAt = obj.meta && obj.meta.lastBackupAt || null;
        persist(); emit(); return { ok: true, errors: [] };
      },
      clearAll: function () {
        var keepTheme = data.meta.theme;
        data = Core.emptyData(); data.meta.theme = keepTheme; data.meta.lastChangeAt = now();
        if (storage) { state.mode = 'local'; state.error = ''; }
        persist(); emit();
      },
      markBackedUp: function () { data.meta.lastBackupAt = now(); data.meta.lastChangeAt = data.meta.lastChangeAt || data.meta.lastBackupAt; persist(); emit(); },
      exportJSON: function () { return JSON.stringify(data, null, 2); },
      needReminder: function () { return Core.needBackupReminder(data.meta, now()); }
    };
  }
  return { KEY: KEY, createStore: createStore };
});
