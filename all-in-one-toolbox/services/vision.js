// 拍照识字 / 拍照翻译：选图、读取 base64、拼提示词。纯逻辑集中在 Node 可测的部分，页面只做交互。
const { compressToLimit } = require('../utils/image-compress');
const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_SIDE_NOTE = '图片超过 2 MB';

const TARGETS = [
  { id: 'zh', label: '中文' },
  { id: 'en', label: 'English' },
  { id: 'ja', label: '日本語' },
  { id: 'ko', label: '한국어' }
];

function mimeOf(path) {
  const s = String(path || '');
  if (/\.jpe?g(?:\?|$)/i.test(s)) return 'image/jpeg';
  if (/\.png(?:\?|$)/i.test(s)) return 'image/png';
  if (/\.webp(?:\?|$)/i.test(s)) return 'image/webp';
  return '';
}

function defaultTarget(lang) {
  return lang === 'zh' ? 'en' : 'zh';
}

function targetLabel(id) {
  const t = TARGETS.find((x) => x.id === id);
  return t ? t.label : TARGETS[1].label;
}

// 模型提示词：识字只要原文，翻译先给译文再按需附原文
function ocrPrompt(lang) {
  return lang === 'en'
    ? 'Read all the text in this image and output it as plain text in the original reading order. Do not translate, explain or add anything else. Keep line breaks where they matter.'
    : '请识别这张图片中的所有文字，按原文顺序输出纯文本。不要翻译、不要解释、不要添加其他内容；需要时保留换行。';
}

function translatePrompt(lang, targetId) {
  const target = targetLabel(targetId);
  if (lang === 'en') {
    return 'Read the text in this image and translate it into ' + target + '. Output the translation first; if useful, add the original text below under "Original:". Keep the original tone and formatting. Do not add explanations.';
  }
  return '请识别这张图片中的文字并翻译成' + target + '。先输出译文；需要时在下面用「原文：」附上识别出的原文。保持原文语气和排版，不要添加额外解释。';
}

// 从本地临时文件读出 data URL。超过 2 MB 时拒绝（页面可先压缩再读）
function readDataUrl(w, path) {
  return new Promise((resolve, reject) => {
    const mime = mimeOf(path);
    if (!mime) return reject(Object.assign(new Error('unsupported'), { code: 'E_IMAGE_FORMAT' }));
    const fs = w && w.getFileSystemManager && w.getFileSystemManager();
    if (!fs || !fs.readFile) return reject(Object.assign(new Error('no fs'), { code: 'E_FS' }));
    fs.readFile({
      filePath: path,
      encoding: 'base64',
      success: (res) => {
        const b64 = String((res && res.data) || '');
        if (!b64) return reject(Object.assign(new Error('empty'), { code: 'E_EMPTY_FILE' }));
        if (b64.length * 0.75 > MAX_IMAGE + 1024) return reject(Object.assign(new Error(MAX_SIDE_NOTE), { code: 'E_IMAGE_LARGE' }));
        resolve('data:' + mime + ';base64,' + b64);
      },
      fail: () => reject(Object.assign(new Error('read failed'), { code: 'E_READ' }))
    });
  });
}

// 选择或拍摄一张图片（先压缩）。返回 { path, size }
function pickImage(w, sourceType = 'album') {
  return new Promise((resolve, reject) => {
    if (!w) return reject(new Error('no wx'));
    const done = (res) => {
      const f = res && res.tempFiles && res.tempFiles[0];
      if (!f) return reject(Object.assign(new Error('no file'), { code: 'E_CANCEL' }));
      const p = f.tempFilePath || f.path;
      // 拍照原图通常超过 2 MB：先自动压缩/缩放，压完仍超限才交给 readDataUrl 报 E_IMAGE_LARGE
      compressToLimit(w, p, f.size, MAX_IMAGE).then(
        (out) => resolve({ path: out.path, size: out.size, compressed: out.compressed }),
        () => resolve({ path: p, size: Number(f.size) || 0, compressed: false })
      );
    };
    const fail = (e) => {
      const msg = String((e && e.errMsg) || '');
      reject(Object.assign(new Error(msg || 'pick failed'), { code: /cancel/i.test(msg) ? 'E_CANCEL' : 'E_PICK' }));
    };
    if (w.chooseMedia) {
      w.chooseMedia({ count: 1, mediaType: ['image'], sourceType: [sourceType], sizeType: ['compressed'], success: done, fail });
    } else if (w.chooseImage) {
      w.chooseImage({ count: 1, sourceType: [sourceType], sizeType: ['compressed'], success: done, fail });
    } else {
      reject(Object.assign(new Error('unsupported'), { code: 'E_UNSUPPORTED' }));
    }
  });
}

// 调用多模态模型：把图片和提示词作为一条 user 消息发送
async function ask(ai, { dataUrl, prompt, model = 'hy4-flash' }) {
  const messages = [{
    role: 'user',
    content: [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: dataUrl } }
    ]
  }];
  const res = await ai.chat({ model, messages, timeoutMs: 90000 });
  const text = String((res && res.text) || '').trim();
  if (!text) throw Object.assign(new Error('empty'), { code: 'E_EMPTY' });
  return text;
}

module.exports = { MAX_IMAGE, TARGETS, mimeOf, defaultTarget, targetLabel, ocrPrompt, translatePrompt, readDataUrl, pickImage, ask };
