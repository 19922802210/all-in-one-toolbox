// English language pack: sections live in locales/en/*.js and are merged here. Keys must match zh.js one-to-one (unit test).
module.exports = Object.assign({},
  require('./en/core'),
  require('./en/cfg'),
  require('./en/pages'),
  require('./en/chat'),
  require('./en/image'),
  require('./en/tools'),
  require('./en/copy'),
  require('./en/ocr')
);
