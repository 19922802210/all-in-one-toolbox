// AI 调用唯一入口。页面不得直接访问云开发 AI
const core = require('./ai-core');
const usageService = require('./usage');
const envUtil = require('../utils/env');
const { resolveModel } = require('../config/models');

const IMAGE_OPTIONS = { modelName: core.IMAGE_MODEL, modelPath: 'cloudbase/wand/hunyuan-image/v35-generation', extractPath: 'choices.0.delta.image' };
const FLUSH_MS = 80;
const IDLE_MS = 30000; // 收到首块后，相邻两块之间最多等这么久
const LATE_WAIT_MS = 10 * 60 * 1000; // 生图超时后继续等晚到结果的上限
const STOP = {}; // 停止标记

const MOCK_TEXT = '这是示例回复：张三的周报已整理好。';

function createAi(deps = {}) {
  const usage = deps.usage || usageService;
  const now = deps.now || Date.now;
  const later = deps.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.clearTimeout || ((t) => clearTimeout(t));
  const noTemperature = {}; // 本次启动内不接受温度的模型
  let mock = null;

  const getWx = () => deps.wx || (typeof wx !== 'undefined' ? wx : null);
  // 真机/开发者工具里（没有注入 deps.wx 时）检查是否配置了环境 ID；测试注入 deps.wx 时由 deps.envConfigured 决定
  const envOk = () => {
    if (deps.envConfigured !== undefined) return deps.envConfigured !== false;
    // 以 app.js 启动时读到的结果为准（globalData.envId 未配置时为空字符串）
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && app.globalData && 'envId' in app.globalData) return !!app.globalData.envId;
    return deps.wx ? true : envUtil.read().configured;
  };
  const getAI = () => {
    const w = getWx();
    const AI = w && w.cloud && w.cloud.extend && w.cloud.extend.AI;
    if (!AI) throw core.coded('E_SDK_MISSING', 'no ai');
    if (!envOk()) throw core.coded('E_NO_ENV', 'env not configured');
    return AI;
  };

  function setMock(value) {
    mock = value === true ? {} : value || null;
  }

  function sdkVersion() {
    const w = getWx();
    try {
      return (w.getAppBaseInfo ? w.getAppBaseInfo() : w.getSystemInfoSync()).SDKVersion || '';
    } catch (e) {
      return '';
    }
  }

  function support() {
    if (mock) return { text: true, image: true, sdkVersion: 'mock' };
    const version = sdkVersion();
    let text = true; let why = 'E_SDK_MISSING';
    try { getAI(); } catch (e) { text = false; if (e && e.code === 'E_NO_ENV') why = 'E_NO_ENV'; }
    const image = text && (!version || core.compareVersion(version, '3.17.4') >= 0);
    return { text, image, sdkVersion: version, reason: image ? '' : core.ERRORS[why][0] };
  }

  function withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const timer = later(() => reject(core.coded('E_TIMEOUT', 'timeout')), ms);
      Promise.resolve(promise).then((v) => { cancel(timer); resolve(v); }, (e) => { cancel(timer); reject(e); });
    });
  }

  function pickModel(model, onModelReplaced) {
    const r = resolveModel(model, now());
    if (r.replaced && onModelReplaced) onModelReplaced(model, r.model);
    return r.model;
  }

  const temperatureFor = (model, t) => (noTemperature[model] ? undefined : t);

  function record(model, used) {
    usage.record({ model, kind: 'text', promptTokens: used.promptTokens, completionTokens: used.completionTokens, estimated: used.estimated });
  }
  // 请求已发出但客户端放弃等待：服务端可能仍在处理并计费，记一次「超时」调用（不计 Token）
  const recordTimeout = (model, kind = 'text') => usage.record({ model, kind, timedOut: true });
  const isTimeout = (e) => core.normalizeError(e).code === 'E_TIMEOUT';

  async function chat({ model, messages, temperature, timeoutMs = 60000, onModelReplaced }) {
    try {
      const id = pickModel(model, onModelReplaced);
      const call = (t) => {
        const req = core.buildChatRequest(id, messages, t);
        if (mock) return Promise.resolve(mock.chat ? mock.chat(req) : { choices: [{ message: { content: MOCK_TEXT } }] });
        return getAI().createModel('cloudbase').generateText(req);
      };
      const t = temperatureFor(id, temperature);
      let res;
      try {
        try {
          res = await withTimeout(call(t), timeoutMs);
          if (res && res.error) throw res.error;
        } catch (e) {
          if (t === undefined || !core.isParamError(e)) throw e;
          noTemperature[id] = true;
          res = await withTimeout(call(undefined), timeoutMs);
        }
      } catch (e) {
        if (isTimeout(e)) recordTimeout(id);
        throw e;
      }
      const text = core.extractText(res);
      const used = core.extractUsage(res, messages, text);
      record(id, used);
      return { text, usage: used, model: id };
    } catch (e) {
      throw core.normalizeError(e);
    }
  }

  function mockStream(req) {
    let i = 0;
    const next = () => new Promise((resolve) => later(() => {
      if (i >= MOCK_TEXT.length) return resolve({ done: true });
      const value = MOCK_TEXT.slice(i, i + 3);
      i += 3;
      resolve({ value, done: false });
    }, 30));
    return Promise.resolve({ textStream: { [Symbol.asyncIterator]: () => ({ next }) } });
  }

  // 流式对话。timeoutMs：等首块的上限；idleMs：首块之后相邻两块的上限，超时保留已收到内容并标记 interrupted
  function stream({ model, messages, temperature, onText, onDegrade, onModelReplaced, timeoutMs = 60000, idleMs = IDLE_MS }) {
    let stopped = false;
    let fireStop;
    const stopSignal = new Promise((resolve) => { fireStop = () => resolve(STOP); });
    let iterator = null;
    let full = '';
    let sent = false;
    let pending = '';
    let timer = null;
    let idleTimer = null;
    const IDLE = core.coded('E_IDLE', 'idle');

    // 取下一块，idleMs 内没有就以 IDLE 拒绝
    const nextStep = () => new Promise((resolve, reject) => {
      idleTimer = later(() => { idleTimer = null; reject(IDLE); }, idleMs);
      const done = () => { if (idleTimer) { cancel(idleTimer); idleTimer = null; } };
      Promise.resolve().then(() => iterator.next()).then((v) => { done(); resolve(v); }, (e) => { done(); reject(e); });
    });

    const flush = () => {
      if (timer) { cancel(timer); timer = null; }
      if (!pending) return;
      const delta = pending;
      pending = '';
      if (onText) onText(delta, full);
    };
    const close = () => {
      if (iterator && iterator.return) {
        try { Promise.resolve(iterator.return()).catch(() => {}); } catch (e) { /* 忽略 */ }
      }
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (idleTimer) { cancel(idleTimer); idleTimer = null; }
      fireStop();
      close();
    };

    async function degrade(id, reason) {
      if (onDegrade) onDegrade(reason);
      const res = await Promise.race([chat({ model: id, messages, temperature, timeoutMs }), stopSignal]);
      if (res === STOP) return { text: '', usage: core.extractUsage(null, messages, ''), model: id, stopped: true, degraded: true };
      if (onText) onText(res.text, res.text);
      return Object.assign(res, { stopped: false, degraded: true });
    }

    // 首包前：发起请求并取第一块。
    // 只有「请求还没发出、且已确定没有流式接口」时返回 null 走整段降级；
    // 请求一旦发出，返回形状不对也不再重发（避免同一个问题计费两次）
    async function open(id, t) {
      const req = core.buildStreamInput(id, messages, t);
      let res;
      if (mock) {
        if (mock.stream === null) return null; // 模拟「基础库没有流式接口」
        sent = true;
        res = await (mock.stream ? mock.stream(req.data) : mockStream(req));
      } else {
        const m = getAI().createModel('cloudbase');
        if (typeof m.streamText !== 'function' || typeof Symbol === 'undefined' || !Symbol.asyncIterator) return null;
        sent = true;
        res = await m.streamText(req);
      }
      if (res && res.error) throw res.error;
      const source = res && res.textStream;
      if (!source || typeof source[Symbol.asyncIterator] !== 'function') throw core.coded('E_STREAM_SHAPE', 'no textStream after send');
      iterator = source[Symbol.asyncIterator]();
      if (stopped) { close(); return STOP; }
      return iterator.next();
    }

    async function run(id) {
      let t = temperatureFor(id, temperature);
      let first;
      let streamError = null;
      try {
        try {
          first = await Promise.race([withTimeout(open(id, t), timeoutMs), stopSignal]);
        } catch (e) {
          if (t === undefined || !core.isParamError(e)) throw e;
          noTemperature[id] = true;
          first = await Promise.race([withTimeout(open(id, undefined), timeoutMs), stopSignal]);
        }
      } catch (e) {
        close();
        if (sent && isTimeout(e)) recordTimeout(id);
        throw e;
      }
      if (first === null) return degrade(id, 'no-stream');

      let step = first;
      let interrupted = false;
      try {
        while (step !== STOP && !stopped && !step.done) {
          if (step.value) {
            full += step.value;
            pending += step.value;
            if (!timer) timer = later(flush, FLUSH_MS);
          }
          step = await Promise.race([nextStep(), stopSignal]);
        }
      } catch (e) {
        const idle = e === IDLE;
        if (idle) close(); // 不再等这个迭代器
        if (!full) throw e;
        if (idle) {
          interrupted = true;
          streamError = core.normalizeError(IDLE);
        } else {
          streamError = core.normalizeError(e); // 保留已生成内容
        }
      }
      flush();
      if (!full && !stopped) throw core.coded('E_EMPTY', 'empty stream');
      const used = core.extractUsage(null, messages, full);
      if (sent) record(id, used);
      const result = { text: full, usage: used, model: id, stopped, degraded: false, interrupted };
      if (streamError) result.error = streamError;
      return result;
    }

    const done = Promise.resolve()
      .then(() => run(pickModel(model, onModelReplaced)))
      .catch((e) => { throw core.normalizeError(e); });
    return { done, stop };
  }

  // 生图。超时后请求无法取消，服务端可能仍在生成并扣费：
  // 抛 E_IMAGE_TIMEOUT（不建议立即重试），同时继续等原请求，晚到的结果交给 onLate(img)；
  // 原请求最终失败或 lateWaitMs 内没回来，调用 onLate(null)
  async function image({ prompt, size = '1024x1024', seed, timeoutMs = 150000, slowMs = 90000, lateWaitMs = LATE_WAIT_MS, onSlow, onLate } = {}) {
    let slow = null;
    let timedOut = false;
    const finish = (res, late) => {
      const img = core.extractImage(res);
      // 晚到的结果：超时那次已经计过调用次数，这里只补张数
      usage.record({ model: core.IMAGE_MODEL, kind: 'image', resolvedLate: !!late });
      return Object.assign(img, { size, prompt, usage: res && res.usage });
    };
    try {
      const req = core.buildImageRequest(prompt, size, seed);
      if (!mock && !support().image) throw core.coded('E_SDK_MISSING', 'sdk too old');
      if (onSlow) slow = later(onSlow, slowMs);
      const call = mock
        ? Promise.resolve(mock.image ? mock.image(req) : { choices: [{ delta: { image: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpUWwAAAABJRU5ErkJggg==', width: 1, height: 1 } } }] })
        : getAI().createModel(IMAGE_OPTIONS).generateText(req);
      const res = await new Promise((resolve, reject) => {
        const timer = later(() => {
          timedOut = true;
          recordTimeout(core.IMAGE_MODEL, 'image');
          reject(core.coded('E_IMAGE_TIMEOUT', 'image timeout'));
          if (!onLate) return;
          let settled = false;
          const settle = (v) => { if (settled) return; settled = true; cancel(giveUp); onLate(v); };
          const giveUp = later(() => settle(null), lateWaitMs);
          Promise.resolve(call).then((r) => {
            let img = null;
            try { img = finish(r, true); } catch (e) { img = null; }
            settle(img);
          }, () => settle(null));
        }, timeoutMs);
        Promise.resolve(call).then((v) => { if (!timedOut) { cancel(timer); resolve(v); } }, (e) => { if (!timedOut) { cancel(timer); reject(e); } });
      });
      return finish(res);
    } catch (e) {
      throw core.normalizeError(e);
    } finally {
      if (slow) cancel(slow);
    }
  }

  // 下载并永久保存。失败不抛错，返回 persisted:false 和远程地址
  function saveImage(url) {
    const w = getWx();
    const hostMatch = /^https?:\/\/([^/?#]+)/.exec(url);
    const host = hostMatch ? hostMatch[1] : '';
    const bad = (reason) => ({ path: url, persisted: false, reason, host });
    if (mock) return Promise.resolve(bad('mock'));
    return new Promise((resolve) => {
      w.downloadFile({
        url,
        success: (res) => {
          if (res.statusCode !== 200) return resolve(bad('download'));
          w.getFileSystemManager().saveFile({
            tempFilePath: res.tempFilePath,
            success: (s) => resolve({ path: s.savedFilePath, persisted: true }),
            fail: () => resolve(bad('quota'))
          });
        },
        fail: (e) => resolve(bad(/domain/.test((e && e.errMsg) || '') ? 'domain' : 'download'))
      });
    });
  }

  return { chat, stream, image, saveImage, support, setMock };
}

module.exports = Object.assign(createAi(), { createAi });
