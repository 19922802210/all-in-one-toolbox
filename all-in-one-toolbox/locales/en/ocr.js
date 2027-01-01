// English strings: Photo OCR (ocr) and Photo translate (translate)
module.exports = {
  ocr: {
    navTitle: 'Photo OCR',
    title: 'Take or pick a photo to extract its text',
    desc: 'Good for paper documents, signs and manuals. The image is sent to the cloud model; the result stays on this device.',
    camera: 'Take photo', album: 'Choose from album',
    busy: 'Reading the image…', busyHint: 'Usually a few seconds',
    resultTitle: 'Extracted text', copy: 'Copy text', copied: 'Copied', copyEmpty: 'Nothing to copy yet',
    retake: 'New photo', preview: 'Selected image',
    failed: 'Could not read the image. Please retry',
    hint: 'Results are for reference only; check important content yourself. The image is used only for this request and is not sent to any other server.',
    imageLarge: 'The image is still over 2 MB after compression; try another one', imageFormat: 'Only JPG, PNG and WebP images are supported',
    readFailed: 'Could not read the image. Please retry', pickFailed: 'Could not pick the image. Please retry', unavailable: 'This WeChat version cannot pick images',
    noEnv: 'CloudBase env ID is not configured: copy config.example.js to config.js, fill in your env ID and rebuild (see README)',
    previewFailed: 'The image expired or cannot be opened'
  },
  translate: {
    navTitle: 'Photo translate',
    title: 'Take or pick a photo to translate its text',
    desc: 'Reads the text in the image, then translates it into the language you pick. The image is sent to the cloud model; the result stays on this device.',
    target: 'Translate into', targetHint: 'Preset from your interface language; you can change it any time',
    camera: 'Take photo', album: 'Choose from album',
    busy: 'Reading and translating…', busyHint: 'Usually a few seconds',
    resultTitle: 'Translation', copy: 'Copy text', copied: 'Copied', copyEmpty: 'Nothing to copy yet',
    retake: 'New photo', retranslate: 'Translate again', preview: 'Selected image',
    failed: 'Could not translate. Please retry',
    hint: 'Translations are for reference only; check important content yourself. The image is used only for this request and is not sent to any other server.',
    imageLarge: 'The image is still over 2 MB after compression; try another one', imageFormat: 'Only JPG, PNG and WebP images are supported',
    readFailed: 'Could not read the image. Please retry', pickFailed: 'Could not pick the image. Please retry', unavailable: 'This WeChat version cannot pick images',
    noEnv: 'CloudBase env ID is not configured: copy config.example.js to config.js, fill in your env ID and rebuild (see README)',
    previewFailed: 'The image expired or cannot be opened'
  }
};
