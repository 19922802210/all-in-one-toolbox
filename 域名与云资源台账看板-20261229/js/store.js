/* 存储:localStorage 读写,可注入 storage 便于测试;不可用时降级内存 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Store = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var KEY = 'domain-cloud-ledger:v1';
  function create(storage) {
    var mem = null, memory = false, corrupt = false;
    try { if (!storage) throw 0; storage.setItem(KEY + ':t', '1'); storage.removeItem(KEY + ':t'); } catch (e) { memory = true; }
    return {
      isMemory: function () { return memory; },
      isCorrupt: function () { return corrupt; },
      // 读取;数据损坏时返回空数组并备份原文,不立即覆盖
      load: function () {
        if (memory) return mem || [];
        var raw = storage.getItem(KEY);
        if (raw === null) return [];
        try { var d = JSON.parse(raw); if (!Array.isArray(d)) throw 0; return d; }
        catch (e) { corrupt = true; try { storage.setItem(KEY + ':corrupt-backup', raw); } catch (e2) {} return []; }
      },
      save: function (items) {
        mem = items;
        if (memory) return false;
        try { storage.setItem(KEY, JSON.stringify(items)); return true; }
        catch (e) { memory = true; return false; }
      }
    };
  }
  return { create: create, KEY: KEY };
});
