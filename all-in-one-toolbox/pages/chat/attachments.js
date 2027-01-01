// Attachment preparation stays separate from the UI and model transport.
const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_TEXT = 64 * 1024;
const EMOJI = ['😀', '😊', '👍', '❤️', '🎉', '🙏'];
const MARKER = '[图片附件 / Image attachment]';
const translations = {
  zh: {
    add: '添加附件', emoji: '表情', photo: '选择图片', camera: '拍照', video: '选择视频', file: '选择文件',
    remove: '移除', unavailable: '当前微信版本不支持此入口', imageLarge: '图片压缩后仍超过 2 MB，请换一张再试',
    imageFormat: '仅支持 JPG、PNG、WebP 图片', readFailed: '读取失败，请重试',
    imageReady: '图片已选；发送至混元后保存在本机对话', imageModel: '图片需要混元 4 或混元 4 Flash，请先切换模型',
    imageRetry: '图片问题暂不支持重新生成，请重新选择图片再发送', fileReady: '已读取文本：',
    textLarge: '文本文件超过 64 KB，请拆分后重试', encoding: '仅支持 UTF-8 文本文件',
    fileUnsupported: '支持 UTF-8 文本文件（txt、md、csv、json、xml、log）与 PDF、DOCX、XLSX 文档（不超过 8 MB）。PDF/DOCX/XLSX 解析需先在云开发环境部署 document-bridge 云函数（含依赖）；老版 DOC 请另存为 DOCX。未解析的文件不会发送给模型。',
    videoUnsupported: '当前不读取视频，也不抽帧或发送封面；尚未接入视频模型。',
    parseTitle: '解析文档',
    parseNote: '文件会上传到你的云开发环境提取文字（需已部署 document-bridge 云函数并安装依赖），解析后会尝试删除云端副本。仅支持 PDF、DOCX、XLSX 且不超过 8 MB；提取的文字会随对话发送给模型。',
    parsing: '正在解析…',
    parseFailed: '文档解析失败：请确认文件为 PDF/DOCX/XLSX 且不超过 8 MB、未加密，或稍后重试',
    docDeployFailed: '文档解析失败：文档云函数 document-bridge 尚未部署（或未安装依赖），请在小程序云开发环境部署该云函数后再试'
  },
  en: {
    add: 'Add attachment', emoji: 'Emoji', photo: 'Choose image', camera: 'Camera', video: 'Choose video', file: 'Choose file',
    remove: 'Remove', unavailable: 'This feature is unavailable in this WeChat version', imageLarge: 'Image is still over 2 MB after compression; try another one',
    imageFormat: 'Only JPG, PNG and WebP images are supported', readFailed: 'Could not read the file',
    imageReady: 'Image selected; sent to Hunyuan and saved locally in chat', imageModel: 'Images require Hunyuan 4 or Hunyuan 4 Flash; switch models first',
    imageRetry: 'Image regeneration is unavailable; select the image and send it again', fileReady: 'Text read: ',
    textLarge: 'Text file exceeds 64 KB; split it and try again', encoding: 'Only UTF-8 text files are supported',
    fileUnsupported: 'Supports UTF-8 text files (txt, md, csv, json, xml, log) and PDF, DOCX and XLSX documents up to 8 MB. Parsing PDF/DOCX/XLSX requires the document-bridge cloud function (with dependencies) deployed in your CloudBase environment; save old .doc files as DOCX first. Files that are not parsed are never sent to the model.',
    videoUnsupported: 'Video is not read, sampled or sent. A video model is not connected.',
    parseTitle: 'Parse document',
    parseNote: 'The file is uploaded to your own CloudBase environment to extract text (the document-bridge cloud function and its dependencies must be deployed), and the cloud copy is deleted afterwards. Only PDF, DOCX and XLSX up to 8 MB are supported. The extracted text is sent to the model with your message.',
    parsing: 'Parsing…',
    parseFailed: 'Document parsing failed. Check that the file is a PDF, DOCX or XLSX under 8 MB and not encrypted, or retry later',
    docDeployFailed: 'Document parsing failed: the document-bridge cloud function is not deployed (or its dependencies are missing). Deploy it in your CloudBase environment and try again'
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

