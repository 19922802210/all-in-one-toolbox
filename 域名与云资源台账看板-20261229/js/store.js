/* 存储:localStorage 读写,可注入 storage 便于测试。
   - 存储完全不可用(无 storage、探测写入或读取抛错):进入内存模式,isMemory() 为真。
   - 某次写入失败(多为写满):isFailing() 为真,数据暂存内存;之后每次保存都重试,成功即恢复。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Store = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var KEY = 'domain-cloud-ledger:v1';
  var BACKUP_KEY = KEY + ':corrupt-backup';
  function create(storage) {
    var mem = null, memory = false, corrupt = false, failing = false, backedUp = false;
    try { if (!storage) throw 0; storage.setItem(KEY + ':t', '1'); storage.removeItem(KEY + ':t'); } catch (e) { memory = true; }
    function readRaw() { return storage.getItem(KEY); }
    var api = {
      isMemory: function () { return memory; },
      isCorrupt: function () { return corrupt; },
      isFailing: function () { return failing; },
      // 整体损坏时原文是否已成功写入备份键
      isBackedUp: function () { return backedUp; },
      // 读取原始数组(不做逐条校验,由 Core.sanitizeList 负责);整体损坏时返回空数组并备份原文,不覆盖
      load: function () {
        if (memory) return mem || [];
        var raw;
        try { raw = readRaw(); } catch (e) { memory = true; return mem || []; }
        corrupt = false;
        if (raw === null) return [];
        try { var d = JSON.parse(raw); if (!Array.isArray(d)) throw 0; return d; }
        catch (e) { corrupt = true; backedUp = api.backup(raw); return []; }
      },
      // 把当前主键原文(或给定文本)写入备份键;返回是否成功
      backup: function (raw) {
        if (memory) return false;
        try {
          var v = raw === undefined ? readRaw() : raw;
          if (v === null) return false;
          storage.setItem(BACKUP_KEY, v); return true;
        } catch (e) { return false; }
      },
      save: function (items) {
        mem = items;
        if (memory) return false;
        try { storage.setItem(KEY, JSON.stringify(items)); failing = false; return true; }
        catch (e) { failing = true; return false; }
      }
    };
    return api;
  }
  return { create: create, KEY: KEY, BACKUP_KEY: BACKUP_KEY };
});
