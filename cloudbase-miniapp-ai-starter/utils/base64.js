// UTF-8 安全的 Base64（纯函数，不依赖 atob/TextEncoder）
// 第三轮（对照自用版第二轮 R1–R3 独立实现）：解码同时接受标准与 URL 安全（- _）写法、可省略末尾 =、
// 自动去掉 data:...;base64, 前缀；错误按原因细分（e.reason 是当前界面语言的说明）；
// 可直接拿到字节，方便页面把二进制内容按十六进制显示。encode(str)/decode(b64) 的原有行为不变。
const TABLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const tr = (key, params) => require('./i18n').t(key, params);

// reasonKey 为 locales 的 fmt 分区下的 key
function fail(reasonKey, params) {
  const e = new Error(tr('fmt.base64Invalid'));
  e.code = 'E_BASE64';
  e.reasonKey = reasonKey || '';
  e.reason = reasonKey ? tr('fmt.' + reasonKey, params) : '';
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

// 说明为什么不是合法的 Base64，返回 [reasonKey, params]
function whyInvalid(s) {
  const m = /[^A-Za-z0-9+/\-_=]/.exec(s);
  if (m) return ['base64BadChar', { c: Array.from(s.slice(m.index, m.index + 2))[0], n: Array.from(s.slice(0, m.index)).length + 1 }];
  if (/[+/]/.test(s) && /[-_]/.test(s)) return ['base64Mixed'];
  if (/=[^=]/.test(s) || /={3,}$/.test(s)) return ['base64PadPos'];
  if (/=/.test(s)) return ['base64PadLen'];
  return ['base64Len'];
}

// Base64 文本 -> 字节数组。接受空白换行、URL 安全写法、省略填充；开头的 data:...;base64, 前缀会被去掉
function decodeBytes(b64) {
  let s = String(b64).trim().replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '');
  const bad = () => fail(...whyInvalid(s));
  if (!/^[A-Za-z0-9+/\-_]*={0,2}$/.test(s)) bad();
  if (/[+/]/.test(s) && /[-_]/.test(s)) bad();
  if (/=$/.test(s) && s.length % 4 !== 0) bad();
  s = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (s.length % 4 === 1) bad();
  const bytes = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < s.length; i += 1) {
    buf = ((buf << 6) | TABLE.indexOf(s[i])) & 0xffffff;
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
    const err = new Error('E_UTF8');
    err.code = 'E_UTF8';
    throw err;
  }
}

// Base64 -> 文字；不是合法 Base64 或解出的不是 UTF-8 时都抛 E_BASE64（图标等调用方只认这一个错误码）
function decode(b64) {
  const bytes = decodeBytes(b64);
  try {
    return utf8Decode(bytes);
  } catch (e) {
    return fail('base64NotUtf8');
  }
}

module.exports = { encode, decode, decodeBytes, utf8Bytes, utf8Decode, encodeBytes };
