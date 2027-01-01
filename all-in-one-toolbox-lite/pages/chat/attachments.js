// 聊天附件：限制、类型判断与发送内容组装（纯函数，不访问 wx）
const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_TEXT = 64 * 1024;
const MARKER = '[图片附件 / Image attachment]';

const isText = (name) => /\.(txt|md|csv|json|xml|log)$/i.test(String(name || ''));

// 仅支持 JPEG、PNG、WebP
function imageMime(path) {
  const p = String(path || '');
  if (/\.jpe?g(?:\?|$)/i.test(p)) return 'image/jpeg';
  if (/\.png(?:\?|$)/i.test(p)) return 'image/png';
  if (/\.webp(?:\?|$)/i.test(p)) return 'image/webp';
  return '';
}

// 只有混元 4 / 混元 4 Flash 支持图片输入
const supportsImage = (model) => model === 'hy4' || model === 'hy4-flash';
const hasImageMarker = (text) => String(text || '').includes(MARKER);

// UTF-8 字节数（不依赖 TextEncoder）
function utf8Length(str) {
  const s = String(str || '');
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

const baseName = (path) => String(path || '').split(/[\\/]/).pop() || 'file';

// 把附件拼进用户消息：
// - text：正文附在问题后，与对话一起保存在本机
// - image：本机只存文字 + 标记；本次请求带 base64 data URL（不落盘）
function compose(text, attachment) {
  const question = String(text || '').trim();
  if (!attachment) return { stored: question, content: undefined };
  if (attachment.kind === 'text') {
    return { stored: question + '\n\n[' + attachment.name + ']\n' + attachment.data, content: undefined };
  }
  if (attachment.kind === 'image') {
    return { stored: question + '\n' + MARKER, content: [{ type: 'text', text: question }, { type: 'image_url', image_url: { url: attachment.data } }] };
  }
  throw new Error('Unsupported attachment');
}

module.exports = { MAX_IMAGE, MAX_TEXT, MARKER, isText, imageMime, supportsImage, hasImageMarker, utf8Length, baseName, compose };
