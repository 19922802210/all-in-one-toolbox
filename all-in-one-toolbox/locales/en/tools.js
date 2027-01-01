// English strings: Toolbox home and the visible tools (unit converter, word count, currency)
module.exports = {
  tl: {
    navTitle: 'Toolbox', searchPlaceholder: 'Search tools, e.g. unit, word count, currency', emptyTitle: 'No tools found', emptyDesc: 'Try another keyword, such as "unit" or "currency"', clearSearch: 'Clear search',
    foot: 'Unit conversion and word count run on your phone. Currency conversion needs exchange rates'
  },
  tool_unit: {
    from: 'From', to: 'To', swap: '⇅ Swap', inputPlaceholder: 'Enter a number', outputPlaceholder: 'Result, or type here directly', hint: 'Both boxes accept input. Edit one side and the other is calculated. Results keep 12 significant digits',
    copyEmpty: 'Enter a number to convert first', length: 'Length', weight: 'Weight', temperature: 'Temperature',
    mm: 'Millimeter', cm: 'Centimeter', m: 'Meter', km: 'Kilometer', in: 'Inch', ft: 'Foot', yd: 'Yard', mi: 'Mile', chi: 'Chinese chi', li: 'Chinese li',
    mg: 'Milligram', g: 'Gram', kg: 'Kilogram', t: 'Tonne', jin: 'Chinese jin', liang: 'Chinese liang', lb: 'Pound', oz: 'Ounce', C: 'Celsius ℃', F: 'Fahrenheit ℉', K: 'Kelvin K',
    enterNumber: 'Enter a number', onlyNumber: 'Numbers only, e.g. 12.5 or -3', tooBig: 'The number is too large', pickCategory: 'Pick a conversion type', pickUnit: 'Pick a unit', belowZero: 'Temperature cannot be below absolute zero (-273.15℃)'
  },
  tool_wordcount: {
    placeholder: 'Type or paste text here. Counts update below', emptyHint: 'Nothing yet. All numbers below are 0', hint: 'Characters are counted as you see them: combined emoji (like 👨‍👩‍👧), flags and accented letters each count as 1. A single line break at the end does not start a new line. English words include numbers and forms like don\'t',
    copyStats: 'Copy stats', copyEmpty: 'Enter some text to count first', copied: 'Stats copied', inputLabel: 'Input text',
    chars: 'Characters', charsNoSpace: 'Without spaces', cjk: 'Chinese characters', words: 'English words', lines: 'Lines', paragraphs: 'Paragraphs', bytes: 'UTF-8 bytes'
  },
  tool_currency: {
    amountLabel: 'Amount', amountPlaceholder: 'Enter an amount', targetLabel: 'Convert to', noData: 'No data',
    rateMeta: '{source} · rate date {date}', disclaimer: 'For reference only. Actual exchange rates and fees depend on your provider.',
    copyResult: 'Copy result', refresh: 'Update rates', copied: 'Copied', noCopy: 'Nothing to copy yet', copyRateDate: 'Rate date: {date}',
    cacheSource: 'Offline cache', remoteSource: 'Frankfurter reference rates',
    noNetwork: 'Cannot update rates: check your network first. If it keeps failing, add https://api.frankfurter.dev to the request allowed domains under Development → Development Settings → Server Domains in the WeChat Mini Program admin', cacheSaveFailed: 'Rates updated, but saving the cache failed',
    staleCache: 'Update failed. Still using the last cache; check the date. If it keeps failing, make sure https://api.frankfurter.dev is in the request allowed domains in the WeChat Mini Program admin', noRates: 'No rates yet. Go online and retry. If it keeps failing, add https://api.frankfurter.dev to the request allowed domains in the WeChat Mini Program admin',
    names: {
      CNY: 'CNY Chinese yuan', USD: 'USD US dollar', EUR: 'EUR Euro', JPY: 'JPY Japanese yen', HKD: 'HKD Hong Kong dollar', GBP: 'GBP British pound',
      AUD: 'AUD Australian dollar', CAD: 'CAD Canadian dollar', CHF: 'CHF Swiss franc', SGD: 'SGD Singapore dollar', KRW: 'KRW Korean won', NZD: 'NZD New Zealand dollar'
    }
  }
};
