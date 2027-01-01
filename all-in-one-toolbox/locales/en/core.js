// English strings: common, tab bar, storage and backup errors, AI error codes, formatting
module.exports = {
  common: {
    appName: 'All-in-One Toolbox',
    tabHome: 'Home', tabChat: 'Chat', tabImage: 'Create', tabTools: 'Tools', tabMine: 'Me',
    emptyTitle: 'Nothing here yet', errorTitle: 'Something went wrong', retry: 'Retry', errorCode: 'Error code: ',
    ok: 'OK', cancel: 'Cancel', confirmTitle: 'Confirm', copy: 'Copy', copied: 'Copied', copyFailed: 'Copy failed',
    delete: 'Delete', deleted: 'Deleted', clear: 'Clear', close: 'Close', save: 'Save', back: 'Back', fav: 'Favorite', faved: 'Favorited', unfav: 'Unfavorite',
    opFailed: 'Operation failed', saveFailed: 'Save failed', deleteFailed: 'Delete failed', saveToAlbum: 'Save to album', albumDenied: 'No album permission. Allow "Save to album" in Settings and try again', albumFailed: 'Could not save to album', savedAlbum: 'Saved to album',
    readLocalFailed: 'Could not read local data. Please retry', result: 'Result', copyResult: 'Copy result',
    themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark', langAuto: 'System', langZh: '中文', langEn: 'English', sep: '; ',
    kv: '{k}: {v}', withCode: '{msg} ({code})', codeFallback: 'Code', generating: ' (generating)', copyCode: 'Copy code'
  },
  storage: {
    tooBig: 'Content is too large to store', noSpace: 'Storage is full. Please clear history', removeFailed: 'Delete failed',
    newSession: 'New chat', sessionFull: 'You already have {n} chats. Delete an old one first', sessionMissing: 'Chat not found',
    favEmpty: 'Nothing to favorite', favDup: 'Already favorited', favFull: 'You have 300 favorites. Delete some first',
    imageMissing: 'Image record not found', draftTooLong: 'Draft is too long', unknownScope: 'Unknown clear scope',
    aux: { recent: 'Recent', draft: 'Draft', usage: 'Usage', noSpace: 'Storage is full. {what} could not be saved; clear history or gallery in Settings', tooBig: '{what} is too long and could not be saved' }
  },
  backupCheck: {
    notBackup: 'Not a backup file from this toolbox', schema: 'Backup version is not supported', tooBig: 'Backup exceeds 5 MB',
    settingsMissing: 'Settings are missing', customPrompts: 'Custom prompts are malformed', lang: 'Language setting is malformed', sessions: 'Chats are malformed', messages: 'Messages are malformed',
    favs: 'Favorites are malformed', gallery: 'Gallery is malformed', recent: 'Recent list is malformed', usage: 'Usage is malformed', drafts: 'Drafts are malformed',
    allInvalid: 'Every entry in the backup is malformed; import refused', rollbackFailed: '; rollback was not complete either: {n} items could not be restored. Do not clear the mini program data; import the backup again or restart and check',
    shareUnsupported: 'This WeChat version cannot share files; use Copy instead', writeFailed: 'Could not write the file', readFailed: 'Could not read the file',
    stageNoSpace: 'Storage is full: import needs temporary space equal to one backup. Clear the gallery or history in Settings and try again',
    stageNoSpaceUntouched: 'Storage is full: import needs temporary space equal to one backup. Your data was not changed. Clear the gallery or history in Settings and try again',
    customPromptDefault: 'Custom',
    stageMismatch: 'The staged data read back does not match the backup ({key}); import abandoned',
    commitNoSpace: 'Storage is full: writing the new data failed',
    recoverDone: 'The last import was interrupted and has been completed', recoverFailTitle: 'The last import did not finish',
    recoverFailBody: 'Storage is full: {n} items were not written. Clear the gallery or history in Me → Settings; the import will finish next time the mini program opens, or import the backup again on the Backup page.'
  },
  errors: {
    E_SDK_MISSING: 'Your WeChat base library is too old. Update WeChat or set the DevTools base library to 3.17.4 or newer',
    E_MODEL_OFFLINE: 'This model is retired or unavailable. Pick another model',
    E_QUOTA: 'Quota is used up or resources are insufficient. Check the resource packs in the CloudBase console (do not enable paid plans)',
    E_RATE: 'Too many requests. Wait a few seconds and retry',
    E_MODERATION: 'The content did not pass moderation. Try rephrasing',
    E_AUTH: 'CloudBase is not ready: make sure you entered your own AppID (guest mode does not work)',
    E_NO_ENV: 'CloudBase env ID is not configured: copy config.example.js to config.js, fill in your env ID and rebuild (see README)',
    E_PARAM: 'Parameters were rejected. Restore the default temperature in Settings',
    E_TIMEOUT: 'Waited too long; the network may be slow or the model is busy. Please retry',
    E_NET: 'Network unreachable. Check your connection and retry',
    E_SERVER: 'Service error. Please try again later',
    E_EMPTY: 'The model returned no content. Retry or rephrase',
    E_STREAM_SHAPE: 'The request was sent but the response was not streamed. It was not resent automatically to avoid double billing. You can retry later',
    E_IDLE: 'No new content for a long time; stopped, and the part already received is kept',
    E_IMAGE_TIMEOUT: 'No image after a long wait. The server may still be generating and may have billed you; a late result is added to the gallery automatically. Wait a few minutes before retrying',
    E_STORAGE: 'Local storage is full. Clear history in Settings',
    E_UNKNOWN: 'Something went wrong. Please retry'
  },
  fmt: {
    morning: 'Good morning', noon: 'Good afternoon', afternoon: 'Good afternoon', evening: 'Good evening',
    weekday: '{d}', weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    div1: '1000000000', unit1: '{n}B', digits1: '2', div2: '1000000', unit2: '{n}M', digits2: '1', div3: '1000', unit3: '{n}K', digits3: '1',
    base64Invalid: 'Not valid Base64 text',
    base64BadChar: 'Contains a character Base64 does not allow: "{c}" (character {n})', base64Mixed: 'Standard (+ /) and URL-safe (- _) alphabets are mixed', base64PadPos: '= may only appear at the end, at most twice',
    base64PadLen: 'With = padding the total length must be a multiple of 4; characters may be missing or extra', base64Len: 'Wrong length (after removing =, length mod 4 is 1); characters may be missing', base64NotUtf8: 'The decoded bytes are not UTF-8 text'
  },
  menu: { cancel: 'Cancel' }
};
