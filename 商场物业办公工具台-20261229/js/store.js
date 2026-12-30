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
        // 不覆盖原始数据:进入内存模式;同时把原文另存一份,之后导入备份或载入演示数据覆盖主键时也能找回
        var copyKey = KEY + '_broken_' + now();
        var saved = false;
        try { storage.setItem(copyKey, raw); saved = true; } catch (e) { /* 空间不足时无法另存,仍保留主键原文 */ }
        state.mode = 'memory'; state.brokenKey = saved ? copyKey : '';
        state.error = '本地数据无法识别(' + v.errors[0] + '),为避免覆盖原数据已使用内存模式' + (saved ? ',原始内容已另存为 ' + copyKey : '') + '。可在"数据与设置"导入备份后恢复。';
        data = Core.emptyData(); return;
      }
      data = Core.normalizeData(obj);
    }
    // 整体替换数据:先写盘,写盘失败则不替换(回滚),返回错误
    function commitReplace(next) {
      if (storage) {
        try { storage.setItem(KEY, JSON.stringify(next)); }
        catch (e) { return { ok: false, errors: ['写入本地存储失败(可能空间已满或被禁用),操作未生效,现有数据保持不变。'] }; }
        state.mode = 'local'; state.error = ''; state.brokenKey = '';
      }
      data = next; emit();
      return { ok: true, errors: [] };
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
      // 用校验过的备份整体替换。opts.fromBackupFile:数据来自备份文件,视为已备份(不立即提醒)
      // 校验失败或写盘失败都不改动现有数据
      replaceAll: function (obj, o2) {
        var v = Core.validateBackup(obj);
        if (!v.ok) return { ok: false, errors: v.errors };
        var next = Core.normalizeData(Core.clone(obj));
        var t = now();
        next.meta.lastChangeAt = t;
        next.meta.lastBackupAt = (o2 && o2.fromBackupFile) ? t : null;
        // 导入后若之前是"数据损坏"内存模式,写盘成功即恢复正常模式
        return commitReplace(next);
      },
      clearAll: function () {
        var next = Core.emptyData(); next.meta.theme = data.meta.theme; // 清空后无内容可备份,不触发提醒
        return commitReplace(next);
      },
      // 其他标签页改了数据时重新读取(浏览器 storage 事件)
      reload: function () { state = { mode: 'local', error: '' }; load(); emit(); },
      // at:备份内容对应的时间(导出时刻)。用户在提示条里确认"已保存"时才调用,确认前的改动不算进这次备份
      markBackedUp: function (at) { data.meta.lastBackupAt = typeof at === 'number' ? at : now(); data.meta.lastChangeAt = data.meta.lastChangeAt || data.meta.lastBackupAt; persist(); emit(); },
      exportJSON: function () { return JSON.stringify(data, null, 2); },
      needReminder: function () { return Core.needBackupReminder(data.meta, now()); }
    };
  }
  return { KEY: KEY, createStore: createStore };
});
