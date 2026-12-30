// English strings: Toolbox home and the 11 tools (tool names and descriptions are in the tools section of cfg.js)
module.exports = {
  tl: {
    navTitle: 'Toolbox', searchPlaceholder: 'Search tools, e.g. json, QR code', emptyTitle: 'No tools found', emptyDesc: 'Try another keyword, such as "encode" or "time"', clearSearch: 'Clear search',
    foot: 'Everything runs on your phone. Nothing goes online or is uploaded'
  },
  tool_timestamp: {
    tsTitle: 'Timestamp → date', tsHint: 'The unit is detected from the length: 10 digits are seconds, 13 milliseconds, 16 microseconds, 19 nanoseconds. Conversion to milliseconds rounds down', tsPlaceholder: 'e.g. 1700000000',
    dtTitle: 'Date → timestamp', dtHint: 'Without a time zone it uses your phone\'s local time zone, and the time part is optional. You can also paste back the UTC time shown above (e.g. 2025-01-02T03:04:05.123Z or +08:00)', dtPlaceholder: 'e.g. 2025-01-02 03:04:05', now: 'Now',
    recognized: 'Read as', unitSec: 'seconds', unitMs: 'milliseconds', unitUs: 'microseconds', unitNs: 'nanoseconds', local: 'Local time', utc: 'UTC time', zone: 'Time zone', zoneLocal: 'Local time zone',
    empty: 'Enter a timestamp first', notNumber: 'A timestamp must be a number, e.g. 1700000000 or 1700000000000', tooBig: 'The number is too large for a valid date',
    emptyDate: 'Enter a date and time first', badFormat: 'Wrong format. Use 2025-01-02 03:04:05 (the time is optional, and you can add .123 milliseconds and a Z or +08:00 time zone)', notExist: 'This date and time does not exist. Check the month, day and time', badZone: 'Invalid time zone. It must be between -14:00 and +14:00, with minutes up to 59'
  },
  tool_json: {
    inputLabel: 'JSON input', placeholder: 'Paste JSON text here', indent2: 'Indent 2 spaces', indent4: 'Indent 4 spaces', indentTab: 'Indent with tabs', format: 'Format', minify: 'Minify', check: 'Validate',
    hint: 'Numbers and strings are kept exactly as written, so integers longer than 16 digits keep their precision and duplicate keys are not merged (you get a notice). A BOM at the start is removed automatically', noResult: 'No result to use yet', copyEmpty: 'Nothing to copy yet. Format or minify first',
    empty: 'Enter or paste JSON first', position: 'Line {line}, column {col}: {reason}. Near: {near}', invalid: 'This text is not valid JSON', valid: 'Valid JSON', minified: 'Minified', formatted: 'Formatted',
    sumArray: ' (array, {n} items)', sumObject: ' (object, {n} properties)', sumValue: ' (single value)',
    unexpectedEnd: 'the text ended unexpectedly', unexpectedChar: 'found unexpected character "{c}"',
    errUnicode: '\\u must be followed by 4 hex digits', errEscape: 'unknown escape sequence. A backslash can only be followed by " \\ / b f n r t u', errNewline: 'a string cannot contain a raw line break. Write it as \\n', errControl: 'a string cannot contain raw control characters such as Tab. Use an escape like \\t', errStringEnd: 'the string has no closing quote', errNumber: 'invalid number', errMinus: 'a minus sign must be followed by a digit', errLeadingZero: 'numbers cannot start with 0 (like 01). Use a string "01" if you need the zero', errDecimal: 'a decimal point must be followed by a digit', errDepth: 'nesting is too deep (more than 500 levels)',
    errKeyQuote: 'a key in double quotes is needed here, {d}', errKeyBare: 'keys must be wrapped in double quotes, e.g. "name"', errColon: 'a colon ":" is needed after the key, {d}', errCommaObj: 'a comma "," or a closing brace "}" is needed here, {d}', errCommaArr: 'a comma "," or a closing bracket "]" is needed here, {d}', errTrailing: 'the content should have ended here, {d}', errTrailingComma: 'there is an extra comma "," after the last item. Remove it', needValue: 'a value is needed here (string, number, object, array, true, false or null), {d}', errParse: 'cannot parse',
    expEnd: 'the text ended unexpectedly. A closing bracket or quote may be missing', expSingleQuote: 'JSON strings and keys need double quotes ("), not single quotes', expComment: 'JSON does not allow comments. Remove the // or /* */ comment', expFullSpace: 'there is a full-width space here. Replace it with a normal space or remove it', expBom: 'there is an invisible BOM character (U+FEFF) here. Remove it', expCnPunct: 'this is the Chinese punctuation mark "{c}". JSON needs ASCII punctuation', expNonStd: 'JSON does not support {w}. Use null or a string instead',
    noteSep: '. ', bomRemoved: 'Removed the invisible BOM character (U+FEFF) at the start', duplicates: '{n} duplicate keys: {list}{more}. All are kept as written, but many programs only keep the last one', dupItem: '"{k}" (line {line})', dupSep: ', ', dupMore: ' and more', unsafeNumber: 'Contains numbers beyond JavaScript precision, kept as written'
  },
  tool_wordcount: {
    placeholder: 'Type or paste text here. Counts update below', emptyHint: 'Nothing yet. All numbers below are 0', hint: 'Characters are counted as you see them: combined emoji (like 👨‍👩‍👧), flags and accented letters each count as 1. A single line break at the end does not start a new line. English words include numbers, accented letters and forms like don\'t',
    copyStats: 'Copy stats', copyEmpty: 'Enter some text to count first', copied: 'Stats copied', inputLabel: 'Input text',
    chars: 'Characters', charsNoSpace: 'Without spaces', cjk: 'Chinese characters', words: 'English words', lines: 'Lines', paragraphs: 'Paragraphs', bytes: 'UTF-8 bytes'
  },
  tool_textlines: {
    inputLabel: 'One item per line', placeholder: 'One item per line, e.g. a customer list', hint: 'Chinese is sorted by pinyin and numbers by value (item2 comes before item10). A single line break at the end does not count as a line', run: 'Process', emptyOut: 'Nothing left after processing', copyEmpty: 'Nothing to copy yet. Tap "Process" first',
    optTrim: 'Trim spaces', optRemoveEmpty: 'Remove empty lines', optDedupe: 'Remove duplicates (keep the first)', optIgnoreCase: 'Ignore case when deduping', sortNone: 'No sorting', sortAsc: 'Ascending', sortDesc: 'Descending',
    note: '{before} lines before, {after} after, {removed} removed', empty: 'Enter the text to process first, one item per line'
  },
  tool_case: {
    inputLabel: 'Input text', placeholder: 'e.g. hello world or getUserName', modeLabel: 'Convert to', run: 'Convert', hint: 'Camel, Pascal, snake and kebab case are applied line by line. Anything other than letters and digits (spaces, _ - . /, punctuation, emoji) separates words. Chinese characters are kept as words', copyEmpty: 'Nothing to copy yet. Tap "Convert" first',
    upper: 'UPPERCASE', lower: 'lowercase', title: 'Title Case', camel: 'camelCase', pascal: 'PascalCase', snake: 'snake_case', kebab: 'kebab-case', empty: 'Enter the text to convert first', noMode: 'Pick a conversion', noWords: 'There are no letters or digits to convert. Naming styles keep only letters and digits and drop symbols'
  },
  tool_url: {
    inputLabel: 'Input text', placeholder: 'e.g. https://example.com/search?q=Zhang San', modeLabel: 'Mode', hint: 'Parameter mode is for the value in ?a=here. Full URL mode only escapes Chinese characters, spaces and similar', encode: 'Encode', decode: 'Decode',
    modeComponent: 'Parameter value (escape all)', modeFull: 'Full URL (keep : / ? & =)', noResult: 'No result to use yet', copyEmpty: 'Nothing to copy yet. Encode or decode first',
    empty: 'Enter the text to process first', badEncoding: 'This is not valid URL encoding. It may contain an incomplete %XX, or the data is not UTF-8 text', cannotEncode: 'The text has characters that cannot be encoded (e.g. an unpaired emoji). Check and retry', failed: 'Processing failed. Check the input',
    plusSpace: 'Decode + as a space', plusHint: 'Form submissions and most query strings use + for a space, so this is on by default. A real plus sign is encoded as %2B and is not affected. Turn this off if a + in your text really means a plus sign (for example, text encoded in Full URL mode)',
    badAt: 'This is not valid URL encoding: at character {n} ("{frag}"), {why}', whyHex: '% must be followed by two hex digits', whyUtf8: 'this run of %XX bytes is not valid UTF-8 text'
  },
  tool_base64: {
    inputLabel: 'Input text', placeholder: 'e.g. Hello, world or SGVsbG8=', hint: 'Chinese and emoji are supported (UTF-8). When decoding you can paste Base64 with line breaks. Both the standard and the URL-safe alphabet (- _) work, the trailing = is optional, and a data:...;base64, prefix is removed automatically', encode: 'Encode', encodeUrl: 'Encode (URL-safe)', decode: 'Decode',
    noResult: 'No result to use yet', copyEmpty: 'Nothing to copy yet. Encode or decode first', empty: 'Enter the text to process first',
    decodeFailed: 'Decoding failed: {why}', noteText: 'Decoded as UTF-8. Byte count: {n}', noteBinary: 'The result is not UTF-8 text (it may be binary data such as an image), so it is shown as hex. Byte count: {n}', noteCut: '. Only the first {max} bytes are shown'
  },
  tool_password: {
    length: 'Length: {n}', lengthPre: 'Length: ', lengthPost: ' characters', include: 'Include', hint: 'Every selected type appears at least once. Ambiguous characters are O 0 o I l 1 |', generate: 'Generate password', resultLabel: 'Result (long press to select)', strength: 'Strength: ',
    copyPwd: 'Copy password', another: 'Another one', foot: 'Passwords are generated on this phone only. They are not saved or uploaded. Randomness comes from the system secure random API, and nothing is generated without it', copyFirst: 'Tap "Generate password" first',
    optLower: 'Lowercase letters', optUpper: 'Uppercase letters', optDigit: 'Digits', optSymbol: 'Symbols', optNoAmbiguous: 'Exclude ambiguous characters',
    strengthText: '{label} (about {bits} bits)', noApi: 'This WeChat version has no secure random API (wx.getRandomValues). No password was generated, because one made without it could be guessed. Update WeChat and try again', apiFailed: 'Could not get secure random numbers, so no password was generated. Tap again', apiFailedWhy: 'Could not get secure random numbers ({why}), so no password was generated. Tap again', shortBytes: 'the random data returned was too short',
    levelWeak: 'Weak', levelFair: 'Fair', levelGood: 'Good', levelStrong: 'Strong',
    errRandom: 'Not enough random numbers', lengthRange: 'Length must be a whole number from {min} to {max}', pickType: 'Pick at least one character type', noRandom: 'Could not get random numbers. Please retry', randomShort: 'Not enough random numbers. Tap generate again'
  },
  tool_datediff: {
    startLabel: 'Start date', endLabel: 'End date', pickDate: 'Tap to pick a date', today: 'Today', includeEnd: 'Count the end day too', autoHint: 'Calculated automatically once both dates are picked',
    hint: 'Working days are Monday to Friday. Public holidays and make-up days are not excluded', copy: 'Copy result', copyFirst: 'Pick a start and an end date first',
    reversed: 'The start date is after the end date, so they were swapped', days: 'Days apart', weeks: 'Weeks apart', ymd: 'Years, months, days', workdays: 'Working days',
    daysV: '{n} days', weeksV: '{w} weeks {d} days', ymdV: '{y} years {m} months {d} days', workdaysV: '{n} days',
    pickBoth: 'Pick a start date and an end date', badDate: 'Wrong date format. Use something like 2025-01-02 (year 1000 or later)',
    textRange: '{start} to {end}{rev}', textRev: ' (start is after end, so they were swapped)', textDays: '{n} days apart', textWeeks: 'About {w} weeks {d} days', textYmd: '{y} years {m} months {d} days', textWork: '{n} working days (Monday to Friday, public holidays not excluded)'
  },
  tool_unit: {
    from: 'From', to: 'To', swap: '⇅ Swap', inputPlaceholder: 'Enter a number', outputPlaceholder: 'Result, or type here directly', hint: 'Both boxes accept input. Edit one side and the other is calculated. Results keep 12 significant digits',
    copyEmpty: 'Enter a number to convert first', length: 'Length', weight: 'Weight', temperature: 'Temperature',
    mm: 'Millimeter', cm: 'Centimeter', m: 'Meter', km: 'Kilometer', in: 'Inch', ft: 'Foot', yd: 'Yard', mi: 'Mile', chi: 'Chinese chi', li: 'Chinese li',
    mg: 'Milligram', g: 'Gram', kg: 'Kilogram', t: 'Tonne', jin: 'Chinese jin', liang: 'Chinese liang', lb: 'Pound', oz: 'Ounce', C: 'Celsius ℃', F: 'Fahrenheit ℉', K: 'Kelvin K',
    enterNumber: 'Enter a number', onlyNumber: 'Numbers only, e.g. 12.5 or -3', tooBig: 'The number is too large', pickCategory: 'Pick a conversion type', pickUnit: 'Pick a unit', belowZero: 'Temperature cannot be below absolute zero (-273.15℃)'
  },
  tool_qrcode: {
    inputLabel: 'QR code content', placeholder: 'A URL, text or phone number. Chinese is supported', levelLabel: 'Error correction', hint: 'Higher levels survive more smudges but make a denser pattern. M is usually fine', make: 'Make QR code', save: 'Save to album', copyContent: 'Copy content',
    emptyHint: 'The QR code shows here once generated, and can be saved to your album', levelL: 'L about 7%', levelM: 'M about 15%', levelQ: 'Q about 25%', levelH: 'H about 30%',
    long: 'The content has {n} characters, over {max}. The QR code will be very dense and may not scan. Consider shortening it', empty: 'Enter the content for the QR code first', tooLong: 'The content is too long: about {n} bytes, more than level {lv} can hold (about {max} bytes; a Chinese character takes 3 bytes). Shorten it or lower the level (L holds the most)', genFailed: 'Could not generate the QR code: {msg}',
    noCanvas: 'Canvas not found', canvasNotReady: 'The canvas is not ready. Please tap again in a moment', info: 'Version {v}, {s} × {s} modules', makeFirst: 'Generate a QR code first', saved: 'Saved to album', permTitle: 'Album permission needed', permBody: 'Saving the QR code needs the "add to album" permission. Allow it in Settings and try again.', goSettings: 'Settings', saveFailed: 'Could not save. Please retry',
    copyEmpty: 'Nothing to copy yet', contentCopied: 'Content copied'
  }
};
