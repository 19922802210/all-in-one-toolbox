// 测试辅助：内存版存储 + 假 wx + 真实页面对象（Node 模拟，不是真机）
const { createStorage } = require('../utils/storage');
const ai = require('../services/ai');
const i18n = require('../utils/i18n');

function memory(opts) {
  const map = new Map();
  const adapter = {
    get: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    set: (k, v) => map.set(k, JSON.stringify(v)),
    remove: (k) => map.delete(k),
    keys: () => [...map.keys()]
  };
  return { map, adapter, storage: createStorage(adapter, opts) };
}

// 可控的文本流：chunks 逐块返回；failAt 在第 i 次 next 抛错；hangAt 在第 i 次挂起
const textStream = (chunks, opts = {}) => ({
  textStream: {
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: async () => {
          if (opts.failAt === i) throw new Error('network error');
          if (opts.hangAt === i) return new Promise(() => {});
          return i < chunks.length ? { value: chunks[i++], done: false } : { done: true };
        },
        return: async () => ({ done: true })
      };
    }
  }
});

const PAGE_FILE = require.resolve('../pages/chat/index');

// 搭一套假 wx + 真实 app.js + 页面对象。opts 可覆盖系统语言、主题、基础库版本
function setupPage(opts = {}) {
  const store = new Map(Object.entries(opts.seed || {}));
  const files = new Map();
  const log = {
    toasts: [], modal: [], confirm: true, clip: null, preview: [], album: [], openSetting: 0,
    downloadErr: null, albumErr: null, removedFiles: [], copied: [], written: [],
    hidden: 0, navTitles: [], actionSheetIndex: 0, actionSheetItems: [],
    chooseMediaFiles: null, chooseFiles: null, readData: null, readError: false,
    menuKey: null, menuOpened: null, loading: [], systemTheme: opts.systemTheme || 'light',
    systemLanguage: opts.language || 'zh_CN', themeChangeCbs: [], languageChangeCbs: [],
    cloudCalls: [], uploaded: [], deletedCloud: []
  };
  global.getApp = () => app;
  global.wx = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    getAppBaseInfo: () => ({ SDKVersion: opts.sdk || '3.17.4', language: log.systemLanguage, theme: log.systemTheme }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    setNavigationBarTitle: (o) => log.navTitles.push(o.title),
    onAppHide: () => {}, offAppHide() {},
    onThemeChange: (fn) => log.themeChangeCbs.push(fn),
    onLanguageChange: (fn) => log.languageChangeCbs.push(fn),
    showModal: (o) => { log.modal.push(o); if (o.success) o.success({ confirm: log.confirm }); },
    showToast: (o) => log.toasts.push(o.title),
    hideKeyboard: () => { log.hidden += 1; },
    setClipboardData: (o) => { log.clip = o.data; o.success(); },
    previewImage: (o) => log.preview.push(o),
    saveImageToPhotosAlbum: (o) => {
      if (log.albumErr) o.fail({ errMsg: log.albumErr });
      else { log.album.push(o.filePath); o.success({}); }
    },
    openSetting: () => { log.openSetting += 1; },
    downloadFile: (o) => {
      if (log.downloadErr) o.fail({ errMsg: log.downloadErr });
      else o.success({ statusCode: 200, tempFilePath: 'tmp://dl.png' });
    },
    showActionSheet: (o) => { log.actionSheetItems = o.itemList; o.success({ tapIndex: log.actionSheetIndex }); },
    chooseMedia: (o) => { if (log.chooseMediaFiles) o.success({ tempFiles: log.chooseMediaFiles }); else o.fail({ errMsg: 'cancel' }); },
    chooseMessageFile: (o) => { log.chooseFileType = o.type; if (log.chooseFiles) o.success({ tempFiles: log.chooseFiles }); else o.fail({ errMsg: 'cancel' }); },
    cloud: {
      callFunction: (o) => {
        log.cloudCalls.push(o.data);
        if (log.cloudCall) return log.cloudCall(o);
        o.fail({ errMsg: 'cloud not configured' });
      },
      uploadFile: (o) => {
        log.uploaded.push(o);
        o.success({ fileID: 'cloud://env.bucket/' + o.cloudPath });
      },
      deleteFile: (o) => { log.deletedCloud.push(o.fileList); o.success({}); }
    },
    getFileSystemManager: () => ({
      readFile: (o) => {
        if (log.readError) { o.fail({ errMsg: 'read failed' }); return; }
        const data = log.readData !== null ? log.readData : (files.has(o.filePath) ? files.get(o.filePath) : '');
        o.success({ data });
      },
      copyFile: (o) => {
        log.copied.push([o.srcPath, o.destPath]);
        files.set(o.destPath, files.get(o.srcPath) || 'x');
        o.success();
      },
      unlink: (o) => {
        if (log.unlinkFail) { o.fail({ errMsg: 'unlink failed' }); return; }
        log.removedFiles.push(o.filePath);
        files.delete(o.filePath);
        o.success();
      },
      writeFile: (o) => {
        log.written.push({ filePath: o.filePath, encoding: o.encoding, data: o.data });
        files.set(o.filePath, o.data);
        o.success();
      },
      saveFile: (o) => { o.success({ savedFilePath: o.tempFilePath }); },
      removeSavedFile: (o) => { log.removedFiles.push(o.filePath); if (o.success) o.success(); }
    })
  };
  let appDef;
  global.App = (d) => { appDef = d; };
  let pageDef;
  global.Page = (d) => { pageDef = d; };
  [PAGE_FILE, require.resolve('../utils/page'), require.resolve('../app')].forEach((f) => delete require.cache[f]);
  require('../app');
  const app = Object.assign({}, appDef, {
    globalData: JSON.parse(JSON.stringify(appDef.globalData)),
    themeListeners: [],
    langListeners: []
  });
  app.onLaunch();
  require('../pages/chat/index');
  const inst = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(p) {
      Object.keys(p).forEach((k) => {
        if (k.startsWith('locks.')) { this.data.locks[k.slice(6)] = p[k]; return; }
        const m = /^(\w+)\[(\d+)\]\.(\w+)$/.exec(k);
        if (m) this.data[m[1]][Number(m[2])][m[3]] = p[k];
        else this.data[k] = p[k];
      });
    },
    selectComponent(sel) {
      if (sel === '#aio-toast') return { show: (o) => log.toasts.push(o.text) };
      if (sel === '#aio-menu') return { open: async (o) => { log.menuOpened = o; return log.menuKey; } };
      if (sel === '#aio-loading') return { open: (text) => log.loading.push(['open', text]), close: () => log.loading.push(['close']) };
      return null;
    }
  });
  inst.onLoad({});
  inst.onShow();
  return { inst, app, log, store, files };
}

function cleanup() {
  ai.setMock(null);
  i18n.setLang('zh');
  delete global.Page;
  delete global.App;
  delete global.getApp;
  delete global.wx;
}

const tap = (inst, name, dataset = {}, extra = {}) => inst[name](Object.assign({ currentTarget: { dataset }, detail: {} }, extra));

const send = async (inst, text) => {
  inst.setData({ input: text, canSend: true });
  const p = inst.onSend();
  await new Promise((r) => setImmediate(r));
  await p;
};

module.exports = { memory, textStream, setupPage, cleanup, tap, send, PAGE_FILE };
