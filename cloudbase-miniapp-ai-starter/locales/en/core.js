// English strings: common, tab bar, storage and backup errors, AI error codes, formatting
module.exports = {
  common: {
    appName: 'CloudBase AI Starter',
    tabHome: 'Home', tabChat: 'Chat', tabImage: 'Image', tabTools: 'Tools', tabMine: 'Me',
    emptyTitle: 'Nothing here yet', errorTitle: 'Something went wrong', retry: 'Retry', errorCode: 'Error code: ',
    ok: 'OK', cancel: 'Cancel', confirmTitle: 'Please confirm', copy: 'Copy', copied: 'Copied', copyFailed: 'Copy failed',
    delete: 'Delete', deleted: 'Deleted', clear: 'Clear', save: 'Save', back: 'Back', fav: 'Favorite', faved: 'Favorited', unfav: 'Remove favorite',
    opFailed: 'Action failed', saveFailed: 'Could not save', deleteFailed: 'Could not delete', saveToAlbum: 'Save to album',
    readLocalFailed: 'Could not read local data. Please try again', result: 'Result', copyResult: 'Copy result', useOutput: 'Use as input',
    themeSystem: 'Follow system', themeLight: 'Light', themeDark: 'Dark', langAuto: 'Follow system', langZh: '中文', langEn: 'English', sep: '; ',
    kv: '{k}: {v}',
    withCode: '{msg} ({code})',
    codeFallback: 'code', generating: ' (generating)', copyCode: 'Copy code'
  },
  storage: {
    tooBig: 'Content is too large to store', noSpace: 'Not enough storage space. Please clear some history', removeFailed: 'Could not delete',
    newSession: 'New chat', sessionFull: 'You already have {n} chats. Delete an old one first', sessionMissing: 'Chat not found',
    favEmpty: 'Nothing to favorite', favDup: 'Already in your favorites', favFull: 'Favorites are full ({n}). Delete some first',
    imageMissing: 'Image record not found', draftTooLong: 'Draft is too long', unknownScope: 'Unknown clear scope',
    aux: { recent: 'recent items', draft: 'your draft', usage: 'usage stats', noSpace: 'Storage is full, so {what} could not be saved. Clear history or the gallery in Settings', tooBig: 'Could not save {what}: it is too long' }
  },
  backupCheck: {
    notBackup: 'This is not a backup file from this app', schema: 'Backup version is not supported', tooBig: 'Backup is larger than 5 MB',
    settingsMissing: 'Settings are missing', customPrompts: 'Custom prompts have a wrong format', lang: 'Language setting has a wrong format', sessions: 'Chats have a wrong format', messages: 'Messages have a wrong format',
    favs: 'Favorites have a wrong format', gallery: 'Gallery has a wrong format', recent: 'Recent items have a wrong format', usage: 'Usage has a wrong format', drafts: 'Drafts have a wrong format',
    allInvalid: 'Every entry in this backup is malformed, so it was not imported', rollbackFailed: '. The rollback did not fully succeed either: {n} items could not be restored. Do not clear the mini program data. Import a backup again, or restart and check',
    shareUnsupported: 'This WeChat version cannot share files. Please use copy', writeFailed: 'Could not write the file', readFailed: 'Could not read the file',
    stageNoSpace: 'Not enough storage: importing temporarily needs extra space about the size of the backup. Clear the gallery or history in Settings, then try again',
    stageMismatch: 'The staged data did not match the backup when read back ({key}), so the import was abandoned',
    commitNoSpace: 'Not enough storage. Writing the new data failed while replacing the old data',
    recoverDone: 'Your last backup import was interrupted and has now been completed', recoverFailTitle: 'Last import not finished',
    recoverFailBody: 'Storage is full and {n} items have not been written yet. Clear the gallery or history in Me > Settings and the import will continue the next time you open the app. You can also import again from Backup.'
  },
  errors: {
    E_SDK_MISSING: 'Your WeChat base library is too old. Update WeChat, or set the DevTools base library to 3.17.4 or later',
    E_MODEL_OFFLINE: 'This model is retired or unavailable. Please pick another model',
    E_QUOTA: 'Quota used up or resources insufficient. Free quota only counts three call sources: the mini program base library directly, the mini program through a cloud function or CloudBase Run, and the CloudBase console. Check the resource packs in the CloudBase console (do not enable paid plans)',
    E_RATE: 'Too many requests. Please wait a few seconds and try again',
    E_MODERATION: 'The content did not pass the safety review. Please rephrase it',
    E_AUTH: 'CloudBase environment is not ready. Make sure you filled in your own AppID (guest mode does not work)',
    E_PARAM: 'A parameter was rejected. Restore the default temperature in Settings',
    E_TIMEOUT: 'Waited too long. The network may be slow or the model busy. Please retry',
    E_NET: 'No network. Check your connection and retry',
    E_SERVER: 'The service had an error. Please try again later',
    E_EMPTY: 'The model returned nothing. Please retry or rephrase',
    E_NO_STREAM: 'The request was sent, but no streamed text came back. It was not resent automatically to avoid being charged twice. Tap Retry if you still need it',
    E_STORAGE: 'Local storage is full. Clear some history in Settings',
    E_UNKNOWN: 'Something went wrong. Please retry'
  },
  fmt: {
    morning: 'Good morning', noon: 'Good afternoon', afternoon: 'Good afternoon', evening: 'Good evening',
    weekday: '{d}', weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    div1: '1000000000', unit1: '{n}B', digits1: '2', div2: '1000000', unit2: '{n}M', digits2: '1', div3: '1000', unit3: '{n}K', digits3: '1',
    base64Invalid: 'Not valid Base64 text',
    base64BadChar: 'it contains "{c}", which is not allowed in Base64 (character {n})', base64Mixed: 'it mixes the standard alphabet (+ /) with the URL-safe one (- _)', base64PadPos: '= can only appear at the end, at most twice',
    base64PadLen: 'with = padding the length must be a multiple of 4. A character may have been lost or added when copying', base64Len: 'the length is wrong (without =, it leaves a remainder of 1 when divided by 4). A character may have been lost when copying', base64NotUtf8: 'the decoded data is not UTF-8 text'
  },
  menu: { cancel: 'Cancel' }
};
