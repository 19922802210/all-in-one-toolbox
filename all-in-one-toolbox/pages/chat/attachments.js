// Attachment preparation stays separate from the UI and model transport.
const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_TEXT = 64 * 1024;
const EMOJI = ['😀', '😊', '👍', '❤️', '🎉', '🙏'];
const MARKER = '[图片附件 / Image attachment]';
const translations = {
  zh: {
    add: '添加附件', emoji: '表情', photo: '选择图片', camera: '拍照', video: '选择视频', file: '选择文件',
    remove: '移除', unavailable: '当前微信版本不支持此入口', imageLarge: '图片超过 2 MB，请压缩后重试',
    imageFormat: '仅支持 JPG、PNG、WebP 图片', readFailed: '读取失败，请重试',
    imageReady: '图片已选；发送至混元后保存在本机对话', imageModel: '图片需要混元 4 或混元 4 Flash，请先切换模型',
    imageRetry: '图片问题暂不支持重新生成，请重新选择图片再发送', fileReady: '已读取文本：',
    textLarge: '文本文件超过 64 KB，请拆分后重试', encoding: '仅支持 UTF-8 文本文件',
    fileUnsupported: '目前仅解析 UTF-8 文本文件（txt、md、csv、json、xml、log）。PDF、DOC、DOCX、XLSX 尚未接入解析服务，未发送给模型。',
    videoUnsupported: '当前不读取视频，也不抽帧或发送封面；尚未接入视频模型。'
  },
  en: {
    add: 'Add attachment', emoji: 'Emoji', photo: 'Choose image', camera: 'Camera', video: 'Choose video', file: 'Choose file',
    remove: 'Remove', unavailable: 'This feature is unavailable in this WeChat version', imageLarge: 'Image exceeds 2 MB; compress it and try again',
    imageFormat: 'Only JPG, PNG and WebP images are supported', readFailed: 'Could not read the file',
    imageReady: 'Image selected; sent to Hunyuan and saved locally in chat', imageModel: 'Images require Hunyuan 4 or Hunyuan 4 Flash; switch models first',
    imageRetry: 'Image regeneration is unavailable; select the image and send it again', fileReady: 'Text read: ',
    textLarge: 'Text file exceeds 64 KB; split it and try again', encoding: 'Only UTF-8 text files are supported',
    fileUnsupported: 'Only UTF-8 text files (txt, md, csv, json, xml, log) are parsed. PDF, DOC, DOCX and XLSX need a parser service and are not sent to the model.',
    videoUnsupported: 'Video is not read, sampled or sent. A video model is not connected.'
  }
};
function language(w) {
  try { const info = w.getAppBaseInfo ? w.getAppBaseInfo() : w.getSystemInfoSync(); return /^en/i.test(info.language || '') ? 'en' : 'zh'; } catch (_) { return 'zh'; }
}
const labels = (lang) => translations[lang] || translations.zh;
const isText = (name) => /\.(txt|md|csv|json|xml|log)$/i.test(name || '');
const imageMime = (path) => /\.(jpe?g)(?:\?|$)/i.test(path) ? 'image/jpeg' : /\.png(?:\?|$)/i.test(path) ? 'image/png' : /\.webp(?:\?|$)/i.test(path) ? 'image/webp' : '';
const supportsImage = (model) => model === 'hy4' || model === 'hy4-flash';
const hasImageMarker = (text) => String(text).includes(MARKER);
function compose(text, attachment) {
  if (!attachment) return { stored: text, content: undefined };
  if (attachment.kind === 'text') return { stored: text + '\n\n[' + attachment.name + ']\n' + attachment.data, content: undefined };
  if (attachment.kind === 'image') return { stored: text + '\n' + MARKER, content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: attachment.data } }] };
  throw new Error('Unsupported attachment');
}
module.exports = { MAX_IMAGE, MAX_TEXT, EMOJI, language, labels, isText, imageMime, supportsImage, hasImageMarker, compose };

