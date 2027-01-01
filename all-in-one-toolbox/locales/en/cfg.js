// English strings: models, tools, system prompt presets, quick prompts, image styles (used by config/*.js)
module.exports = {
  models: {
    'hy4-flash': { name: 'Hunyuan 4 Flash', tag: 'Fast', desc: 'Everyday Q&A, rewriting and translation, quick replies' },
    hy4: { name: 'Hunyuan 4', tag: 'Strong', desc: 'Complex analysis, long-form writing and harder reasoning' },
    dsFlash: { name: 'DeepSeek V4.1 Flash', tag: '', desc: 'Code and logical reasoning, solid in Chinese and English' },
    dsFlash1017: { name: 'DeepSeek V4.1 Flash 1017', tag: '', desc: 'Pinned version, more reproducible results' },
    retired: 'Retired', soon: 'Retiring soon ({date})', dateFmt: '{y}-{m}-{d}'
  },
  toolsCfg: {
    timestamp: { name: 'Timestamp', desc: 'Seconds/milliseconds and dates' },
    json: { name: 'JSON formatter', desc: 'Format, minify, validate' },
    wordcount: { name: 'Word count', desc: 'Characters, words, lines' },
    textlines: { name: 'Dedupe & sort', desc: 'Dedupe and sort lines' },
    case: { name: 'Letter case', desc: 'Case and naming styles' },
    url: { name: 'URL encode', desc: 'Encode and decode URLs' },
    base64: { name: 'Base64', desc: 'Handles Chinese text' },
    password: { name: 'Random password', desc: 'Pick length and characters' },
    datediff: { name: 'Date difference', desc: 'Days and workdays' },
    unit: { name: 'Unit converter', desc: 'Length, weight, temperature' },
    qrcode: { name: 'QR code', desc: 'Turn text into a QR code' },
    currency: { name: 'Currency', desc: 'Multi-currency reference rates' }
  },
  presets: {
    general: { name: 'General assistant', text: 'You are a reliable assistant. Give the conclusion first, then the steps or reasons needed. Keep it concise and never make up uncertain facts; say so when unsure.' },
    office: { name: 'Office writing', text: 'You are a senior office writer skilled in weekly reports, notices, emails and meeting minutes. Keep the tone formal but not wordy, with a clear structure and bullets where useful. When information is missing, list what you need before writing.' },
    security: { name: 'Security check', text: 'You are an information security and compliance reviewer. Check the text or code the user provides for passwords, keys, phone numbers, ID numbers or other sensitive data, and for scam wording or clear compliance risks. Point out each location, reason and fix. Do not help with any attack.' },
    translator: { name: 'Translator', text: 'You are a professional translator. Translate Chinese into English and any other language into Chinese; keep the original tone and format, output only the translation, and add one bracketed line at the end for ambiguous terms when needed.' },
    coder: { name: 'Coding assistant', text: 'You are a senior engineer. Explain the idea first, then give runnable code in a fenced block with the language noted. Point out common pitfalls and edge cases; for APIs you are unsure about, say to check the official docs.' }
  },
  chips: {
    weekly: { label: 'Weekly report', text: 'Write a weekly report. What I finished this week:' },
    notice: { label: 'Polish notice', text: 'Make the following notice more formal and concise:\n' },
    translate: { label: 'Translate', text: 'Translate the following:\n' },
    title: { label: 'Headlines', text: 'Give me 5 catchy headlines for the following:\n' },
    polish: { label: 'Polish', text: 'Polish the following text, keeping the meaning and making it read more smoothly:\n' },
    summary: { label: 'Key points', text: 'Summarize the following in 3 to 5 bullet points:\n' },
    mail: { label: 'Write email', text: 'Write a business email to Zhang San, the purpose is:' },
    minutes: { label: 'Minutes', text: 'Turn the following meeting notes into minutes (topics, decisions, action items):\n' }
  },
  styles: {
    photo: { name: 'Photo', words: 'Realistic photography, natural light, crisp detail' },
    illust: { name: 'Illustration', words: 'Flat illustration, bright colors' },
    poster: { name: 'Poster', words: 'Poster design, bold composition, room for a title' },
    guofeng: { name: 'Chinese ink', words: 'Chinese style, ink wash with fine brushwork' },
    cyber: { name: 'Cyberpunk', words: 'Cyberpunk style, neon lights' },
    water: { name: 'Watercolor', words: 'Watercolor, soft blending' },
    render3d: { name: '3D render', words: '3D render style, soft lighting' },
    pixel: { name: 'Pixel art', words: 'Pixel art style' }
  }
};
