// 文档解析：客户端 services/documents.js + 云函数 cloudfunctions/document-bridge
// 云函数的第三方依赖（mammoth/exceljs/docx/pdfkit/yauzl）不在仓库里；这里用打桩模块测试处理逻辑，
// 本机装了 node_modules 时额外跑真实库往返测试。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const client = require('../services/documents');

const CORE_DIR = path.join(__dirname, '..', 'cloudfunctions', 'document-bridge');
const DEPS = ['mammoth', 'exceljs', 'docx', 'pdfkit', 'yauzl'];

function loadCoreWithStubs() {
  const calls = [];
  const stubs = {
    mammoth: { extractRawText: async ({ buffer }) => { calls.push(['mammoth.extractRawText', buffer.length]); return { value: buffer.toString('utf8') }; } },
    exceljs: {
      Workbook: class {
        constructor() {
          this._sheets = [{ name: 'Sheet1', eachRow: (fn) => { const cells = [{ address: 'A1', text: '单元格内容' }]; fn({ eachCell: (o, cb) => cells.forEach(cb) }); } }];
          this.xlsx = { load: async (buf) => { calls.push(['xlsx.load', buf.length]); }, writeBuffer: async () => Buffer.from('xlsx-bytes') };
        }
        addWorksheet(name) { const s = { name, getColumn: () => ({ width: 0 }), addRow() {} }; this._sheets.push(s); return s; }
        eachSheet(fn) { this._sheets.forEach(fn); }
      }
    },
    docx: {
      Document: class { constructor(o) { this.o = o; } },
      Packer: { toBuffer: async (doc) => { calls.push(['docx.pack', doc.o.sections[0].children.length]); return Buffer.from('docx-bytes'); } },
      Paragraph: class { constructor(text) { this.text = text; } }
    },
    pdfkit: function PDFDocument() {
      return { on(ev, fn) { if (ev === 'data') this._data = fn; if (ev === 'end') this._end = fn; return this; }, font() { return this; }, fontSize() { return this; }, text() { return this; }, end() { if (this._data) this._data(Buffer.from('pdf')); if (this._end) this._end(); } };
    },
    yauzl: {
      fromBuffer(buf, opts, cb) {
        const handlers = {};
        const zip = {
          on(ev, fn) { handlers[ev] = fn; if (ev === 'end') setImmediate(() => handlers.end && handlers.end()); return zip; },
          readEntry() {},
          close() {}
        };
        cb(null, zip);
        return zip;
      }
    }
  };
  const orig = Module._load;
  Module._load = function (request, parent, isMain) {
    if (DEPS.includes(request)) return stubs[request];
    return orig.apply(this, arguments);
  };
  try {
    const file = require.resolve(path.join(CORE_DIR, 'core.js'));
    delete require.cache[file];
    return { core: require(file), calls };
  } finally {
    Module._load = orig;
  }
}

test('云函数文件齐全：入口、依赖清单与锁文件；打包 zip 不含云函数（需从仓库取）', () => {
  for (const f of ['index.js', 'core.js', 'package.json', 'package-lock.json']) assert.ok(fs.existsSync(path.join(CORE_DIR, f)), f);
  const pkg = JSON.parse(fs.readFileSync(path.join(CORE_DIR, 'package.json'), 'utf8'));
  ['wx-server-sdk', 'mammoth', 'exceljs', 'docx', 'pdfkit', 'pdfjs-dist', 'yauzl'].forEach((d) => assert.ok(pkg.dependencies[d], '缺少依赖 ' + d));
  assert.match(fs.readFileSync(path.join(CORE_DIR, 'index.js'), 'utf8'), /createHandler\(cloud\)/);
  assert.ok(!fs.existsSync(path.join(CORE_DIR, 'node_modules')), '不把 184MB 的 node_modules 放进简洁版仓库');
});

test('客户端 parse：prepare → uploadFile → parse → 删除云端文件；不合法文件直接拒绝', async () => {
  const calls = [];
  const w = {
    cloud: {
      callFunction(o) {
        calls.push(['call', o.name, o.data.action]);
        if (o.data.action === 'prepare') o.success({ result: { cloudPath: 'document-bridge/owner/in-1.docx' } });
        else { assert.strictEqual(o.data.fileID, 'cloud://env.bucket/document-bridge/owner/in-1.docx'); o.success({ result: { text: '文件正文' } }); }
      },
      uploadFile(o) { calls.push(['upload', o.cloudPath, o.filePath]); o.success({ fileID: 'cloud://env.bucket/document-bridge/owner/in-1.docx' }); },
      deleteFile(o) { calls.push(['delete', o.fileList[0]]); o.success({}); }
    }
  };
  assert.strictEqual(await client.parse(w, { name: 'report.docx', path: 'wxfile://tmp/report.docx', size: 10 }), '文件正文');
  assert.deepStrictEqual(calls, [
    ['call', 'document-bridge', 'prepare'],
    ['upload', 'document-bridge/owner/in-1.docx', 'wxfile://tmp/report.docx'],
    ['call', 'document-bridge', 'parse'],
    ['delete', 'cloud://env.bucket/document-bridge/owner/in-1.docx']
  ]);
  await assert.rejects(client.parse(w, { name: 'a.doc', path: 'local', size: 10 }), (e) => e.code === 'E_DOC_FILE');
  await assert.rejects(client.parse(w, { name: 'a.pdf', path: 'local', size: 9 * 1024 * 1024 }), (e) => e.code === 'E_DOC_FILE');
  await assert.rejects(client.parse(w, { name: 'a.pdf', path: '', size: 10 }), (e) => e.code === 'E_DOC_FILE');
  assert.strictEqual(client.extOf('a.PDF'), 'pdf');
  assert.strictEqual(client.extOf('a.xlsx'), 'xlsx');
  assert.strictEqual(client.extOf('a.txt'), '');
});

test('客户端 parse：云函数调用失败/未部署、返回空文字都有明确错误码，且仍尝试删除上传文件', async () => {
  const noCloud = {};
  await assert.rejects(client.parse(noCloud, { name: 'a.pdf', path: 'p', size: 1 }), (e) => e.code === 'E_DOC_CLOUD');

  const failPrepare = { cloud: { callFunction: (o) => o.fail({ errMsg: 'cloud function not found' }) } };
  await assert.rejects(client.parse(failPrepare, { name: 'a.pdf', path: 'p', size: 1 }), (e) => e.code === 'E_DOC_DEPLOY');
  const failCall = { cloud: { callFunction: (o) => o.fail({ errMsg: 'request:fail timeout' }) } };
  await assert.rejects(client.parse(failCall, { name: 'a.pdf', path: 'p', size: 1 }), (e) => e.code === 'E_DOC_CALL');

  const deleted = [];
  const empty = {
    cloud: {
      callFunction(o) {
        if (o.data.action === 'prepare') o.success({ result: { cloudPath: 'document-bridge/owner/in-2.xlsx' } });
        else o.success({ result: { text: '   ' } });
      },
      uploadFile(o) { o.success({ fileID: 'cloud://env/x' }); },
      deleteFile(o) { deleted.push(o.fileList[0]); o.success({}); }
    }
  };
  await assert.rejects(client.parse(empty, { name: 'a.xlsx', path: 'p', size: 1 }), (e) => e.code === 'E_DOC_EMPTY');
  assert.deepStrictEqual(deleted, ['cloud://env/x']);
});

test('云函数 handler（依赖打桩）：校验身份与文件归属，解析后删除上传文件，支持 docx/xlsx 与导出', async () => {
  const { core, calls } = loadCoreWithStubs();
  const removed = [];
  const cloud = {
    getWXContext: () => ({ OPENID: 'owner123' }),
    downloadFile: async () => ({ fileContent: Buffer.from('文档正文') }),
    deleteFile: async (x) => removed.push(x.fileList[0]),
    uploadFile: async (x) => ({ fileID: 'cloud://env.bucket/' + x.cloudPath })
  };
  const run = core.createHandler(cloud);
  await assert.rejects(run({ action: 'prepare', ext: 'doc' }), /不支持的格式/);

  const prep = await run({ action: 'prepare', ext: 'docx' });
  assert.match(prep.cloudPath, /^document-bridge\/owner123\/in-[a-f0-9]{32}\.docx$/);
  const id = 'cloud://env.bucket/' + prep.cloudPath;
  const parsed = await run({ action: 'parse', ext: 'docx', fileID: id });
  assert.match(parsed.text, /文档正文/);
  assert.deepStrictEqual(removed, [id]);
  assert.ok(calls.some((c) => c[0] === 'mammoth.extractRawText'));

  // 别人的文件不能读、不能删
  await assert.rejects(run({ action: 'parse', ext: 'docx', fileID: id.replace('owner123', 'other123') }), /无权读取此文件/);
  await assert.rejects(run({ action: 'cleanup', ext: 'docx', fileID: id }), /无权删除此文件/);

  // xlsx 提取（打桩单元格）
  const prepX = await run({ action: 'prepare', ext: 'xlsx' });
  const parsedX = await run({ action: 'parse', ext: 'xlsx', fileID: 'cloud://env.bucket/' + prepX.cloudPath });
  assert.match(parsedX.text, /\[Sheet1\]/);
  assert.match(parsedX.text, /A1: 单元格内容/);

  // 导出 xlsx / docx 并清理
  const out = await run({ action: 'export', ext: 'xlsx', text: '中文回复' });
  assert.ok(out.base64 && out.fileID);
  await run({ action: 'cleanup', ext: 'xlsx', fileID: out.fileID });
  assert.strictEqual(removed[removed.length - 1], out.fileID);
  const outDoc = await run({ action: 'export', ext: 'docx', text: '第一行\n第二行' });
  assert.ok(outDoc.base64);
  await assert.rejects(run({ action: 'export', ext: 'pdf', text: 'x' }), /中文字体|字体/);
  await assert.rejects(run({ action: 'export', ext: 'docx', text: '' }), /回复为空/);

  // 身份无效
  const bad = core.createHandler({ getWXContext: () => ({}) });
  await assert.rejects(bad({ action: 'prepare', ext: 'docx' }), /无法验证微信身份/);
  assert.strictEqual(core.belongs(id, 'owner123', 'docx'), true);
  assert.strictEqual(core.belongs(id, 'owner123', 'pdf'), false);
});

test('云函数真实依赖：本机装有 node_modules 时跑真实库往返，否则跳过（部署时由云端安装依赖）', async (t) => {
  let core;
  try {
    delete require.cache[require.resolve(path.join(CORE_DIR, 'core.js'))];
    core = require(path.join(CORE_DIR, 'core.js'));
  } catch (e) {
    t.skip('cloudfunctions/document-bridge/node_modules 未安装；部署时在开发者工具选「云端安装依赖」或执行 npm ci --prefix cloudfunctions/document-bridge');
    return;
  }
  for (const ext of ['docx', 'xlsx']) {
    const bytes = await core.render('中文测试\n=1+1', ext);
    const text = await core.extract(bytes, ext);
    assert.match(text, /中文测试/);
    assert.match(text, /=1\+1/);
  }
  await assert.rejects(core.render('', 'docx'));
  await assert.rejects(core.render('x'.repeat(65537), 'docx'));
});
