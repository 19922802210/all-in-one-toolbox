'use strict';
const crypto = require('crypto');
const mammoth = require('mammoth');
const Excel = require('exceljs');
const { Document, Packer, Paragraph } = require('docx');
const PDFDocument = require('pdfkit');
const yauzl = require('yauzl');
const fs = require('fs');
const path = require('path');
const MAX_FILE = 8 * 1024 * 1024, MAX_TEXT = 64 * 1024, MAX_EXPANDED = 32 * 1024 * 1024;
const allowed = /^(pdf|docx|xlsx)$/;
function zipCheck(buf) {
  return new Promise((resolve, reject) => yauzl.fromBuffer(buf, {lazyEntries: true}, (error, zip) => {
    if (error) return reject(error);
    let size = 0, count = 0, finished = false;
    const fail = (e) => { if (!finished) { finished = true; zip.close(); reject(e); } };
    zip.on('error', fail);
    zip.on('entry', (entry) => {
      size += entry.uncompressedSize; count++;
      if (size > MAX_EXPANDED || count > 5000 || entry.isEncrypted()) return fail(new Error('压缩文件过大或已加密'));
      zip.readEntry();
    });
    zip.on('end', () => { if (!finished) { finished = true; resolve(); } });
    zip.readEntry();
  }));
}
async function extract(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_FILE) throw new Error('文件超过 8 MiB');
  let text = '';
  if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({data:new Uint8Array(buffer), disableFontFace:true, useSystemFonts:true}).promise;
    try {
      if (doc.numPages > 200) throw new Error('PDF 超过 200 页');
      const pages = []; let bytes = 0;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i); const content = await page.getTextContent();
        const line = content.items.map((item) => item.str || '').join(' ');
        bytes += Buffer.byteLength(line, 'utf8');
        if (bytes > MAX_TEXT) throw new Error('提取文字超过 64 KiB，请拆分文件');
        pages.push(line);
      }
      text = pages.join('\n');
    } finally { await doc.destroy(); }
  }
  else if (ext === 'docx') { await zipCheck(buffer); text = (await mammoth.extractRawText({buffer})).value; }
  else if (ext === 'xlsx') {
    await zipCheck(buffer); const book = new Excel.Workbook(); await book.xlsx.load(buffer);
    const lines = []; let cells = 0;
    book.eachSheet((sheet) => { lines.push('[' + sheet.name + ']'); sheet.eachRow((row) => {
      const values = []; row.eachCell({includeEmpty:false}, (cell) => { if (++cells > 50000) throw new Error('单元格过多'); values.push(cell.address + ': ' + cell.text); });
      lines.push(values.join('\t'));
    }); }); text = lines.join('\n');
  } else throw new Error('不支持的格式');
  if (!text || !text.trim()) throw new Error('未提取到文字，扫描文件需要 OCR');
  if (Buffer.byteLength(text, 'utf8') > MAX_TEXT) throw new Error('提取文字超过 64 KiB，请拆分文件');
  return text;
}
async function render(text, ext) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text, 'utf8') > MAX_TEXT) throw new Error('回复为空或超过 64 KiB');
  if (ext === 'docx') return Packer.toBuffer(new Document({sections:[{children:text.split('\n').map(line => new Paragraph(line))}]}));
  if (ext === 'xlsx') {
    const book = new Excel.Workbook(), sheet = book.addWorksheet('Reply'); sheet.getColumn(1).width = 80;
    for (const line of text.split('\n')) { if (line.length > 32767) throw new Error('Excel 单行过长'); sheet.addRow([line]); }
    return Buffer.from(await book.xlsx.writeBuffer());
  }
  if (ext === 'pdf') {
    const font = path.join(__dirname, 'fonts', 'NotoSansSC-Regular.ttf');
    if (!fs.existsSync(font)) throw new Error('云函数未配置中文字体，请查看部署说明');
    return new Promise((resolve,reject) => { try { const doc = new PDFDocument({margin: 48}); const chunks=[]; doc.on('data', b=>chunks.push(b)); doc.on('error',reject); doc.on('end',()=>resolve(Buffer.concat(chunks))); doc.font(font).fontSize(11).text(text); doc.end(); } catch(e) { reject(e); } });
  }
  throw new Error('不支持的格式');
}
const safeOwner = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{5,128}$/.test(id);
function inputPath(owner, ext) { if (!safeOwner(owner) || !allowed.test(ext)) throw new Error('身份或格式无效'); return `document-bridge/${owner}/in-${crypto.randomBytes(16).toString('hex')}.${ext}`; }
function belongs(fileID, owner, ext, kind = 'in') {
  if (!safeOwner(owner) || !allowed.test(ext) || typeof fileID !== 'string') return false;
  const escaped = owner.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  return new RegExp('^cloud://[^/]+/document-bridge/' + escaped + '/' + kind + '-[a-f0-9]{32}\\.' + ext + '$').test(fileID);
}
function createHandler(cloud) {
  return async function(event) {
    const owner = cloud.getWXContext().OPENID;
    if (!safeOwner(owner)) throw new Error('无法验证微信身份');
    const ext = String(event.ext || '').toLowerCase();
    if (!allowed.test(ext)) throw new Error('不支持的格式');
    if (event.action === 'prepare') return { cloudPath: inputPath(owner, ext) };
    if (event.action === 'parse') {
      if (!belongs(event.fileID, owner, ext)) throw new Error('无权读取此文件');
      try { const file = await cloud.downloadFile({fileID:event.fileID}); return {text:await extract(file.fileContent, ext)}; }
      finally { try { await cloud.deleteFile({fileList:[event.fileID]}); } catch (_) {} }
    }
    if (event.action === 'export') {
      const data = await render(event.text, ext);
      if (data.length > 3 * 1024 * 1024) throw new Error('导出文件过大');
      const cloudPath = `document-bridge/${owner}/out-${crypto.randomBytes(16).toString('hex')}.${ext}`;
      const saved = await cloud.uploadFile({cloudPath, fileContent:data});
      return {base64:data.toString('base64'), fileID:saved.fileID, ext};
    }
    if (event.action === 'cleanup') {
      if (!belongs(event.fileID, owner, ext, 'out')) throw new Error('无权删除此文件');
      await cloud.deleteFile({fileList:[event.fileID]}); return {ok:true};
    }
    throw new Error('不支持的操作');
  };
}
module.exports = {createHandler, extract, render, belongs, zipCheck, MAX_FILE, MAX_TEXT};
