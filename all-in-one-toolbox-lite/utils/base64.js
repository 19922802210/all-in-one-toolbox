// UTF-8 安全的 Base64（纯函数，不依赖 atob/TextEncoder）
// 2026-12 第二轮：解码同时接受标准与 URL 安全（- _）写法、可省略末尾 =；错误按原因细分；
// 可直接拿到字节，方便页面把二进制内容按十六进制显示。encode/decode 的原有行为不变。
const TABLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function fail(reason) {
  const e = new Error(reason || '不是有效的 Base64 文本');
  e.code = 'E_BASE64';
  e.reason = reason || '';
  throw e;
}

// 文字 -> UTF-8 字节。不成对的代理按 U+FFFD 编码（与 TextEncoder 一致）
function utf8Bytes(str) {
  const s = String(str);
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdfff) {
      const d = s.charCodeAt(i + 1);
      if (c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i += 1; }
      else c = 0xfffd;
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function encodeBytes(bytes, urlSafe) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += TABLE[n >> 18] + TABLE[(n >> 12) & 63] +
      (i + 1 < bytes.length ? TABLE[(n >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? TABLE[n & 63] : '=');
  }
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out;
}

// opts.urlSafe：输出 URL 安全格式（+ / 换成 - _，去掉末尾 =）
function encode(str, opts = {}) {
  return encodeBytes(utf8Bytes(str), !!opts.urlSafe);
}

// 说明为什么不是合法的 Base64
function whyInvalid(t) {
  const m = /[^A-Za-z0-9+/\-_=]/.exec(t);
  if (m) return `含有 Base64 不允许的字符「${m[0]}」（第 ${Array.from(t.slice(0, m.index)).length + 1} 个字符）`;
  if (/[+/]/.test(t) && /[-_]/.test(t)) return '标准写法（+ /）和 URL 安全写法（- _）混在了一起';
  if (/=[^=]/.test(t) || /={3,}$/.test(t)) return '= 只能出现在末尾，而且最多两个';
  if (/=/.test(t)) return '带 = 填充时总长度应是 4 的倍数，可能复制时少了或多了字符';
  return '长度不对（去掉 = 后长度除以 4 余 1），可能复制时少了字符';
}

// Base64 文本 -> 字节数组。接受空白换行、URL 安全写法、省略填充；开头的 data:...;base64, 前缀会被去掉
function decodeBytes(b64) {
  let t = String(b64).trim().replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '');
  const bad = () => fail(whyInvalid(t));
  if (!/^[A-Za-z0-9+/\-_]*={0,2}$/.test(t)) bad();
  if (/[+/]/.test(t) && /[-_]/.test(t)) bad();
  if (/=$/.test(t) && t.length % 4 !== 0) bad();
  t = t.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (t.length % 4 === 1) bad();
  const bytes = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < t.length; i += 1) {
    buf = ((buf << 6) | TABLE.indexOf(t[i])) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 255);
    }
  }
  return bytes;
}

// 字节 -> 文字；不是合法 UTF-8 时抛 E_UTF8
function utf8Decode(bytes) {
  let pct = '';
  for (let i = 0; i < bytes.length; i += 1) pct += '%' + (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  try {
    return decodeURIComponent(pct);
  } catch (e) {
    const err = new Error('不是合法的 UTF-8');
    err.code = 'E_UTF8';
    throw err;
  }
}

function decode(b64) {
  const bytes = decodeBytes(b64);
  try {
    return utf8Decode(bytes);
  } catch (e) {
    return fail('解码出的内容不是 UTF-8 文字');
  }
}

module.exports = { encode, decode, decodeBytes, utf8Bytes, utf8Decode };
