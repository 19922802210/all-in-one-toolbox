const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../cloudfunctions/document-bridge/core');
const client = require('../services/documents');

test('cloud document formats round-trip using real libraries', async () => {
  for (const ext of ['docx', 'xlsx']) {
    const bytes = await core.render('中文测试\n=1+1', ext);
    const text = await core.extract(bytes, ext);
    assert.match(text, /中文测试/);
    assert.match(text, /=1\+1/);
  }
  await assert.rejects(core.render('', 'docx'));
  await assert.rejects(core.render('x'.repeat(65537), 'docx'));
});

test('cloud handler checks authenticated ownership and removes uploaded input', async () => {
  const removed = [];
  const cloud = {getWXContext:()=>({OPENID:'owner123'}), downloadFile:async()=>({fileContent:await core.render('测试','docx')}), deleteFile:async x=>removed.push(x.fileList[0]), uploadFile:async x=>({fileID:'cloud://env.bucket/'+x.cloudPath})};
  const run = core.createHandler(cloud);
  const prep = await run({action:'prepare',ext:'docx'});
  const id = 'cloud://env.bucket/' + prep.cloudPath;
  assert.match((await run({action:'parse',ext:'docx',fileID:id})).text,/测试/);
  assert.deepEqual(removed,[id]);
  await assert.rejects(run({action:'parse',ext:'docx',fileID:id.replace('owner123','other123')}));
  await assert.rejects(run({action:'cleanup',ext:'docx',fileID:id}));
  const out = await run({action:'export',ext:'xlsx',text:'中文'});
  assert.ok(out.base64 && out.fileID);
  await run({action:'cleanup',ext:'xlsx',fileID:out.fileID});
  assert.equal(removed.at(-1),out.fileID);
});

test('client uploads selected file, invokes parser and cleans cloud file', async () => {
  let deleted = false, uploaded = false;
  const w = {cloud:{callFunction(o){
    if(o.data.action === 'prepare') o.success({result:{cloudPath:'document-bridge/example/in-test.docx'}});
    else { assert.equal(o.data.fileID,'cloud://example'); o.success({result:{text:'文件正文'}}); }
  }, uploadFile(o){uploaded=true;assert.equal(o.filePath,'local');o.success({fileID:'cloud://example'});}, deleteFile(o){deleted=true;o.success({});}}};
  assert.equal(await client.parse(w,{name:'a.docx',path:'local',size:10}),'文件正文');
  assert.ok(uploaded && deleted);
  await assert.rejects(client.parse(w,{name:'a.doc',path:'local',size:10}));
});

test('PDF generated with CJK font is parsed without OCR', async (t) => {
  const fs = require('node:fs'), path = require('node:path');
  const font = path.join(__dirname, '../cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf');
  if (!fs.existsSync(font)) return t.skip('CJK font must be provided for PDF export');
  const data = await core.render('中文测试 Hello PDF', 'pdf');
  assert.match(await core.extract(data, 'pdf'), /中文测试/);
});

test('client writes exported data and requests cloud output cleanup', async () => {
  let wrote = false, cleaned = false;
  const w = {env:{USER_DATA_PATH:'wxfile://usr'}, cloud:{callFunction(o){
    if(o.data.action === 'export') o.success({result:{base64:'YWJj',fileID:'cloud://output'}});
    else {cleaned=true;o.success({result:{ok:true}});}
  }}, getFileSystemManager:()=>({writeFile(o){wrote=true;assert.equal(o.encoding,'base64');o.success();}})};
  const p = await client.exportReply(w,'回复','docx');
  assert.match(p,/\.docx$/); assert.ok(wrote && cleaned);
});
