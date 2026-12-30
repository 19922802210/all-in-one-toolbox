/* 存储：localStorage 读写，可注入 storage 便于测试；失败降级内存 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Store = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var KEY = 'ai-quota-board:v1';
  var BACKUP_KEY = KEY + ':corrupt-backup';
  function create(storage) {
    // unavailable：存储根本不可用（无痕模式禁用等），整页只用内存
    // degraded：最近一次写入失败（多为写满），数据暂存内存；下次保存会重试，成功后自动恢复
    var mem = null, unavailable = false, degraded = false, corrupt = false, backupOk = true;
    try { if (!storage) throw 0; storage.setItem(KEY + ':t', '1'); storage.removeItem(KEY + ':t'); } catch (e) { unavailable = true; }
    function backup() {
      try { var raw = storage.getItem(KEY); if (raw !== null) storage.setItem(BACKUP_KEY, raw); backupOk = true; }
      catch (e) { backupOk = false; }
      return backupOk;
    }
    return {
      isMemory: function () { return unavailable || degraded; },
      isUnavailable: function () { return unavailable; },
      isCorrupt: function () { return corrupt; },
      backupOk: function () { return backupOk; },
      // 把当前原始值复制到备份键（发现无效条目时调用，下次保存前留底）
      backup: function () { return unavailable ? false : backup(); },
      // 读取；数据损坏时返回空数组，并把原值备份到 BACKUP_KEY，下次保存才会覆盖主键
      load: function () {
        if (unavailable || degraded) return mem || [];
        var raw;
        try { raw = storage.getItem(KEY); } catch (e) { degraded = true; return mem || []; }
        if (raw === null) return [];
        try { var d = JSON.parse(raw); if (!Array.isArray(d)) throw 0; corrupt = false; return d; }
        catch (e) { corrupt = true; backup(); return []; }
      },
      save: function (items) {
        mem = items;
        if (unavailable) return false;
        try { storage.setItem(KEY, JSON.stringify(items)); degraded = false; corrupt = false; return true; }
        catch (e) { degraded = true; return false; }
      }
    };
  }
  return { create: create, KEY: KEY, BACKUP_KEY: BACKUP_KEY };
});
