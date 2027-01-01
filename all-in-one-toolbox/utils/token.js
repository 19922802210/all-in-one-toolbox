// Token 粗略估算：中日韩字符每字 1，其他每 4 个字符 1
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/g;

function estimateTokens(text) {
  const s = String(text || '');
  const cjk = (s.match(CJK) || []).length;
  return cjk + Math.ceil((s.length - cjk) / 4);
}

// content 可能是多模态数组（[{type:'text',text}, {type:'image_url',...}]）：只估算文字部分，图片不按 base64 长度算
function contentText(content) {
  if (!Array.isArray(content)) return content;
  return content.map((p) => (p && p.type === 'text' ? p.text : '')).join(' ');
}

const estimateMessages = (messages) =>
  (messages || []).reduce((sum, m) => sum + 4 + estimateTokens(contentText(m && m.content)), 0);

module.exports = { estimateTokens, estimateMessages, contentText };
