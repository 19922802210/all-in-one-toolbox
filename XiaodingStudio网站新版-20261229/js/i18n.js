/* Xiaoding Studio 双语字典与应用函数。浏览器挂到 window.XD_I18N,node 测试用 module.exports。 */
(function (root) {
  'use strict';

  var zh = {
    'title.index': 'Xiaoding Studio | 品牌识别与视觉设计工作室',
    'title.about': '关于 | Xiaoding Studio',
    'desc.index': 'Xiaoding Studio 专注品牌识别与视觉设计:标志、品牌视觉系统、包装与印刷、社交与网页视觉。中英双语沟通。',
    'desc.about': '了解 Xiaoding Studio 的做事方式:先弄清楚品牌要说什么,再决定画什么。',
    'skip': '跳到正文',
    'nav.home': '首页',
    'nav.services': '服务',
    'nav.works': '作品',
    'nav.process': '流程',
    'nav.pricing': '价格',
    'nav.faq': '常见问题',
    'nav.about': '关于',
    'nav.contact': '联系',
    'nav.menu': '菜单',
    'nav.label': '主导航',
    'ctl.langBtn': 'EN',
    'ctl.langBtnLang': 'en',
    'ctl.theme': '深色模式',

    'hero.eyebrow': '品牌识别 · 视觉设计',
    'hero.t1': '把想法,做成',
    'hero.t2': '一眼被记住的品牌。',
    'hero.sub': '从标志到整套视觉系统,先想清楚品牌要说什么,再决定怎么画。独立工作室,中文和英文都能直接沟通。',
    'hero.cta1': '看看作品',
    'hero.cta2': '聊聊你的项目',

    'svc.title': '我们做什么',
    'svc.lead': '围绕「让人记住你」这一件事,提供四类服务。',
    'svc.1.t': '标志设计',
    'svc.1.d': '图形标、字标与组合标。先做小尺寸、单色、反白的检验,再谈好不好看。',
    'svc.2.t': '品牌视觉系统',
    'svc.2.d': '色彩、字体、图形语言与使用规范,让不同人做出来的东西看起来出自同一个品牌。',
    'svc.3.t': '包装与印刷',
    'svc.3.d': '包装、名片、宣传物料的版面与延展,交付可直接送印的文件。',
    'svc.4.t': '社交与网页视觉',
    'svc.4.d': '头像、封面、模板与落地页视觉,保持线上线下一致。',

    'works.title': '作品研究',
    'works.lead': '以下是为展示方法而做的概念研究,品牌均为虚构。',
    'works.badge': '概念作品',
    'works.note': '这些都是概念作品(Concept Work),不是客户项目,也不代表任何真实品牌。真实案例会在获得授权后另行展示。',
    'works.view': '查看详情',
    'work.1.name': 'Orbit Coffee',
    'work.1.type': '标志 · 图形标',
    'work.1.desc': '一家虚构的精品咖啡店,用同心圆表达"绕着一杯咖啡聊天"。',
    'work.1.idea': '用三个偏心的圆环模拟杯口、杯垫与蒸汽的层叠,小尺寸下仍能辨认。重点检验单色与反白版本。',
    'work.1.out': '示例包含:主标志、单色与反白版本、最小使用尺寸示意。',
    'work.2.name': 'Moss & Stone',
    'work.2.type': '字标 · 版式',
    'work.2.desc': '一家虚构的园艺工作室,以字距与负形传达安静、稳重。',
    'work.2.idea': '字标中的"&"用叶片负形替代,配合宽字距的大写字母,在包装与招牌上都有足够留白。',
    'work.2.out': '示例包含:字标、辅助符号、基础版式网格示意。',
    'work.3.name': 'Northfold',
    'work.3.type': '包装 · 延展',
    'work.3.desc': '一个虚构的文具品牌,用折线图案统一一组纸盒与封套。',
    'work.3.idea': '把"折"这个动作抽象成几条斜线,在不同盒型上继续延伸,同一图案换色即可区分产品线。',
    'work.3.out': '示例包含:图案单元、两种盒型的平面示意、配色方案。',
    'work.4.name': 'Kite Studio',
    'work.4.type': '色彩 · 视觉系统',
    'work.4.desc': '一个虚构的创意团队,用一组高对比色块建立识别。',
    'work.4.idea': '主色、辅色与中性色按使用比例排布,并检查深浅背景上的文字对比度,避免"好看但读不清"。',
    'work.4.out': '示例包含:色板与比例、字体搭配、对比度检查思路。',
    'work.5.name': 'Tide Atlas',
    'work.5.type': '图标 · 图形语言',
    'work.5.desc': '一套虚构的海洋主题图标,统一线宽与圆角。',
    'work.5.idea': '先定网格、线宽与端点形状,再画单个图标。这样新增图标时不用重新讨论风格。',
    'work.5.out': '示例包含:图标网格、一组基础图标、绘制规则。',
    'work.6.name': 'Paperlane',
    'work.6.type': '文具 · 印刷',
    'work.6.desc': '一家虚构的小型印刷坊,名片与信纸共用一条"纸巷"线条。',
    'work.6.idea': '一条贯穿名片、信封与信纸的细线,让一套文具即使单独拿出一件也能认出来。',
    'work.6.out': '示例包含:名片、信纸、信封版面示意。',
    'modal.close': '关闭',
    'modal.idea': '思路',
    'modal.out': '内容',
    'modal.cta': '想做类似的研究?聊聊你的项目',

    'proc.title': '合作流程',
    'proc.lead': '每一步都先确认再往下走,不会一次丢给你一堆成品。',
    'proc.1.t': '了解',
    'proc.1.d': '聊清楚你的业务、受众、竞品和不想变成的样子,整理成一页简报。',
    'proc.2.t': '探索',
    'proc.2.d': '给出几个不同方向的草图与关键词,先选方向,不急着精修。',
    'proc.3.t': '设计',
    'proc.3.d': '把选定的方向做完整,并在小尺寸、单色、深浅背景下做检验。',
    'proc.4.t': '交付',
    'proc.4.d': '整理源文件、常用格式和简要使用说明,方便你之后自己用。',

    'price.title': '价格档位',
    'price.lead': '三档示例价格,按项目复杂度调整。',
    'price.note': '以下为示例起价(美元),仅供参考,可根据需求调整,最终以沟通后的报价为准。',
    'price.from': '起',
    'price.1.n': '标志基础',
    'price.1.d': '适合刚起步、先要一个能用的标志。',
    'price.1.a': '标志设计',
    'price.1.b': '单色与反白版本',
    'price.1.c': '常用格式文件',
    'price.2.n': '品牌识别',
    'price.2.d': '标志加基础视觉规范,适合准备正式对外的品牌。',
    'price.2.a': '标志设计',
    'price.2.b': '色彩与字体规范',
    'price.2.c': '基础应用示意',
    'price.3.n': '完整品牌系统',
    'price.3.d': '覆盖多种应用场景,适合需要长期使用的品牌。',
    'price.3.a': '品牌识别全部内容',
    'price.3.b': '包装或印刷物料延展',
    'price.3.c': '品牌使用手册',
    'price.featured': '常见选择',
    'price.cta': '咨询这一档',

    'faq.title': '常见问题',
    'faq.1.q': '没有品牌基础,可以直接开始吗?',
    'faq.1.a': '可以。第一步就是一起整理业务和受众,不需要你提前准备好完整的资料。',
    'faq.2.q': '可以用中文还是英文沟通?',
    'faq.2.a': '都可以。网站、文件和沟通语言都可以按你的习惯选择。',
    'faq.3.q': '最终会拿到哪些文件?',
    'faq.3.a': '常见的矢量与位图格式、单色与反白版本,以及简要的使用说明。具体清单在报价时写明。',
    'faq.4.q': '价格怎么定?',
    'faq.4.a': '页面上的是示例起价。实际报价取决于范围和复杂度,会在开工前书面确认。',
    'faq.5.q': '可以通过 Fiverr 下单吗?',
    'faq.5.a': '可以。如果你更习惯平台的下单与托管流程,可以直接通过 Fiverr 联系。',

    'contact.title': '聊聊你的项目',
    'contact.lead': '简单写几句:做什么、给谁用、想要什么感觉。我们会回复你。',
    'contact.name': '称呼',
    'contact.email': '你的邮箱',
    'contact.msg': '项目简介',
    'contact.namePh': '怎么称呼你',
    'contact.emailPh': 'name@example.com',
    'contact.msgPh': '例如:一家社区烘焙店,需要标志和包装贴纸',
    'contact.send': '用邮件发送',
    'contact.sending': '正在打开邮件…',
    'contact.hint': '点击后会打开你的邮件程序,内容不会经过任何第三方服务器。',
    'contact.direct': '也可以直接联系',
    'contact.mail': '邮箱',
    'contact.fiverr': 'Fiverr 主页',
    'contact.errRequired': '请填写称呼、有效邮箱和项目简介。',
    'contact.errNoMail': '联系邮箱尚未配置,暂时无法发送。请稍后再试。',
    'contact.errNoLink': 'Fiverr 链接尚未配置。',
    'contact.ok': '已尝试打开邮件程序。如果没有弹出,请直接复制上方邮箱发送。',
    'contact.mailSubject': '项目咨询',

    'foot.copy': '© Xiaoding Studio',
    'foot.sites': '双站:dingshuyi.com / wanwenjiao.com',
    'foot.concept': '站内作品均为概念作品。',

    'about.eyebrow': '关于',
    'about.title': '先想清楚,再动手画。',
    'about.lead': 'Xiaoding Studio 是一家专注品牌识别与视觉设计的独立工作室。',
    'about.p1': '很多品牌的问题不在"不够好看",而在"说不清自己是谁"。所以我们的第一步总是提问,而不是打开画板。',
    'about.p2': '设计要经得起真实使用:放得很小、印成单色、放到深色背景上,仍然认得出来。',
    'about.p3': '我们用中文和英文工作,两个站点(dingshuyi.com 与 wanwenjiao.com)分别面向不同的沟通习惯,内容和方法一致。',
    'about.v.title': '做事原则',
    'about.v.1.t': '清晰',
    'about.v.1.d': '一个品牌只说一件最重要的事。',
    'about.v.2.t': '克制',
    'about.v.2.d': '少一点装饰,多一点辨识度。',
    'about.v.3.t': '可用',
    'about.v.3.d': '交付的东西要方便以后自己继续用。',
    'about.note': '本站展示的作品均为概念作品,用于说明方法,不是客户项目。',
    'about.cta': '聊聊你的项目',

    'title.404': '页面不存在 | Xiaoding Studio',
    'nf.title': '这个页面不存在。',
    'nf.lead': '链接可能已经失效,或者地址输错了。',
    'nf.home': '回到首页'
  };

  var en = {
    'title.index': 'Xiaoding Studio | Brand Identity & Visual Design Studio',
    'title.about': 'About | Xiaoding Studio',
    'desc.index': 'Xiaoding Studio designs brand identities: logos, visual systems, packaging and print, social and web visuals. Works in English and Chinese.',
    'desc.about': 'How Xiaoding Studio works: figure out what the brand needs to say, then decide what to draw.',
    'skip': 'Skip to content',
    'nav.home': 'Home',
    'nav.services': 'Services',
    'nav.works': 'Work',
    'nav.process': 'Process',
    'nav.pricing': 'Pricing',
    'nav.faq': 'FAQ',
    'nav.about': 'About',
    'nav.contact': 'Contact',
    'nav.menu': 'Menu',
    'nav.label': 'Main navigation',
    'ctl.langBtn': '中文',
    'ctl.langBtnLang': 'zh-CN',
    'ctl.theme': 'Dark mode',

    'hero.eyebrow': 'Brand identity · Visual design',
    'hero.t1': 'Brands people',
    'hero.t2': 'remember at a glance.',
    'hero.sub': 'From a single logo to a full visual system. We work out what your brand needs to say first, then decide how it looks. An independent studio, happy to work in English or Chinese.',
    'hero.cta1': 'See the work',
    'hero.cta2': 'Tell us about your project',

    'svc.title': 'What we do',
    'svc.lead': 'Four services, all aimed at one thing: being remembered.',
    'svc.1.t': 'Logo design',
    'svc.1.d': 'Symbols, wordmarks and combination marks. We test at small sizes, in one color and in reverse before asking if it looks good.',
    'svc.2.t': 'Brand visual systems',
    'svc.2.d': 'Color, type, graphic language and usage rules, so work made by different people still looks like one brand.',
    'svc.3.t': 'Packaging & print',
    'svc.3.d': 'Layouts and extensions for packaging, cards and printed material, delivered as print-ready files.',
    'svc.4.t': 'Social & web visuals',
    'svc.4.d': 'Avatars, covers, templates and landing page visuals that match your offline identity.',

    'works.title': 'Work studies',
    'works.lead': 'These are concept studies made to show our method. All brands are fictional.',
    'works.badge': 'Concept Work',
    'works.note': 'Everything here is Concept Work, not client projects, and does not represent any real brand. Real case studies will be shown once we have permission.',
    'works.view': 'View details',
    'work.1.name': 'Orbit Coffee',
    'work.1.type': 'Logo · Symbol',
    'work.1.desc': 'A fictional specialty coffee shop. Concentric rings suggest talking around a cup.',
    'work.1.idea': 'Three off-center rings stand for the cup rim, the saucer and the steam. It stays readable when small. The one-color and reversed versions got the most attention.',
    'work.1.out': 'Shown here: primary logo, one-color and reversed versions, minimum size sketch.',
    'work.2.name': 'Moss & Stone',
    'work.2.type': 'Wordmark · Layout',
    'work.2.desc': 'A fictional gardening studio. Letter spacing and negative space carry a calm, steady tone.',
    'work.2.idea': 'The ampersand becomes a leaf cut into negative space, set between widely spaced capitals. There is plenty of air on packaging and signs.',
    'work.2.out': 'Shown here: wordmark, secondary symbol, basic layout grid sketch.',
    'work.3.name': 'Northfold',
    'work.3.type': 'Packaging · Extension',
    'work.3.desc': 'A fictional stationery brand. A fold-line pattern ties a set of boxes and sleeves together.',
    'work.3.idea': 'The act of folding is reduced to a few diagonal lines that continue across different box shapes. Changing the color separates product lines.',
    'work.3.out': 'Shown here: pattern unit, flat sketches of two box types, color scheme.',
    'work.4.name': 'Kite Studio',
    'work.4.type': 'Color · Visual system',
    'work.4.desc': 'A fictional creative team identified by a set of high-contrast color blocks.',
    'work.4.idea': 'Primary, secondary and neutral colors are laid out by usage ratio, and text contrast is checked on light and dark backgrounds, so it never looks good but reads badly.',
    'work.4.out': 'Shown here: palette and proportions, type pairing, contrast-checking approach.',
    'work.5.name': 'Tide Atlas',
    'work.5.type': 'Icons · Graphic language',
    'work.5.desc': 'A fictional ocean-themed icon set with consistent stroke width and corner radius.',
    'work.5.idea': 'We fix the grid, stroke and end caps before drawing any single icon. Adding a new icon later does not reopen the style debate.',
    'work.5.out': 'Shown here: icon grid, a base set of icons, drawing rules.',
    'work.6.name': 'Paperlane',
    'work.6.type': 'Stationery · Print',
    'work.6.desc': 'A fictional small print shop. Cards and letterhead share one "lane" line.',
    'work.6.idea': 'A thin line runs across the card, envelope and letterhead, so any single piece is still recognizable on its own.',
    'work.6.out': 'Shown here: business card, letterhead and envelope layout sketches.',
    'modal.close': 'Close',
    'modal.idea': 'Approach',
    'modal.out': 'What it covers',
    'modal.cta': 'Want a study like this? Tell us about your project',

    'proc.title': 'How we work',
    'proc.lead': 'We confirm each step before moving on. No pile of finished files dropped on you at once.',
    'proc.1.t': 'Discover',
    'proc.1.d': 'We talk through your business, audience, competitors and what you do not want to look like, then write it up as a one-page brief.',
    'proc.2.t': 'Explore',
    'proc.2.d': 'You get a few directions as sketches and keywords. We pick a direction first and polish later.',
    'proc.3.t': 'Design',
    'proc.3.d': 'The chosen direction is built out and tested at small sizes, in one color, and on light and dark backgrounds.',
    'proc.4.t': 'Deliver',
    'proc.4.d': 'Source files, common formats and short usage notes, so you can keep using them on your own.',

    'price.title': 'Pricing',
    'price.lead': 'Three sample tiers, adjusted to the complexity of the project.',
    'price.note': 'Prices below are sample starting prices in USD, for reference only. They can be adjusted, and the final quote is confirmed after we talk.',
    'price.from': 'from',
    'price.1.n': 'Logo Essentials',
    'price.1.d': 'For a new business that needs a working logo first.',
    'price.1.a': 'Logo design',
    'price.1.b': 'One-color and reversed versions',
    'price.1.c': 'Common file formats',
    'price.2.n': 'Brand Identity',
    'price.2.d': 'A logo plus basic visual guidelines, for a brand getting ready to go public.',
    'price.2.a': 'Logo design',
    'price.2.b': 'Color and type guidelines',
    'price.2.c': 'Basic application sketches',
    'price.3.n': 'Full Brand System',
    'price.3.d': 'Covers many applications, for a brand meant to last.',
    'price.3.a': 'Everything in Brand Identity',
    'price.3.b': 'Packaging or print extensions',
    'price.3.c': 'Brand guidelines document',
    'price.featured': 'Most common',
    'price.cta': 'Ask about this tier',

    'faq.title': 'FAQ',
    'faq.1.q': 'Can I start without any brand groundwork?',
    'faq.1.a': 'Yes. The first step is working out your business and audience together, so you do not need to prepare anything complete.',
    'faq.2.q': 'Do you work in English or Chinese?',
    'faq.2.a': 'Both. The site, the files and the conversation can follow whichever you prefer.',
    'faq.3.q': 'Which files do I get at the end?',
    'faq.3.a': 'Common vector and bitmap formats, one-color and reversed versions, and short usage notes. The exact list is written into the quote.',
    'faq.4.q': 'How is the price set?',
    'faq.4.a': 'The prices on this page are sample starting prices. The real quote depends on scope and complexity, and is confirmed in writing before work starts.',
    'faq.5.q': 'Can I order through Fiverr?',
    'faq.5.a': 'Yes. If you prefer the platform\'s ordering and escrow, you can contact us on Fiverr directly.',

    'contact.title': 'Tell us about your project',
    'contact.lead': 'A few lines are enough: what it is, who it is for, and the feeling you want. We will reply.',
    'contact.name': 'Name',
    'contact.email': 'Your email',
    'contact.msg': 'Project brief',
    'contact.namePh': 'What should we call you',
    'contact.emailPh': 'name@example.com',
    'contact.msgPh': 'For example: a neighborhood bakery that needs a logo and sticker labels',
    'contact.send': 'Send by email',
    'contact.sending': 'Opening your email app…',
    'contact.hint': 'This opens your email app. Nothing goes through a third-party server.',
    'contact.direct': 'Or reach us directly',
    'contact.mail': 'Email',
    'contact.fiverr': 'Fiverr profile',
    'contact.errRequired': 'Please fill in your name, a valid email and a project brief.',
    'contact.errNoMail': 'The contact email is not configured yet, so we cannot send. Please try again later.',
    'contact.errNoLink': 'The Fiverr link is not configured yet.',
    'contact.ok': 'We tried to open your email app. If nothing appeared, copy the address above and write to us directly.',
    'contact.mailSubject': 'Project inquiry',

    'foot.copy': '© Xiaoding Studio',
    'foot.sites': 'Sites: dingshuyi.com / wanwenjiao.com',
    'foot.concept': 'All work shown here is Concept Work.',

    'about.eyebrow': 'About',
    'about.title': 'Think first, then draw.',
    'about.lead': 'Xiaoding Studio is an independent studio focused on brand identity and visual design.',
    'about.p1': 'Most brands do not have a "not pretty enough" problem. They have a "cannot say who we are" problem. So our first step is always questions, not the artboard.',
    'about.p2': 'Design has to survive real use: very small, printed in one color, placed on a dark background, and still recognized.',
    'about.p3': 'We work in English and Chinese. The two sites, dingshuyi.com and wanwenjiao.com, suit different communication habits, with the same content and method.',
    'about.v.title': 'Principles',
    'about.v.1.t': 'Clear',
    'about.v.1.d': 'A brand says one most important thing.',
    'about.v.2.t': 'Restrained',
    'about.v.2.d': 'Less decoration, more recognition.',
    'about.v.3.t': 'Usable',
    'about.v.3.d': 'What we hand over should be easy for you to keep using.',
    'about.note': 'All work on this site is Concept Work, made to explain our method. It is not client work.',
    'about.cta': 'Tell us about your project',

    'title.404': 'Page not found | Xiaoding Studio',
    'nf.title': 'This page does not exist.',
    'nf.lead': 'The link may be out of date, or the address was mistyped.',
    'nf.home': 'Back to home'
  };

  var STORE_KEY = 'xd-lang';
  var DICT = { zh: zh, en: en };

  function safeGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* 存储不可用时静默 */ } }

  /* 取词:缺失时回退中文,再回退键名 */
  function t(lang, key) {
    var d = DICT[lang] || zh;
    return d[key] != null ? d[key] : (zh[key] != null ? zh[key] : key);
  }

  /* 决定初始语言:本地记忆 > 浏览器语言 > 中文 */
  function detect() {
    var s = safeGet(STORE_KEY);
    if (s === 'zh' || s === 'en') return s;
    var nl = (root.navigator && (root.navigator.language || '')) || '';
    if (nl && !/^zh/i.test(nl)) return 'en';
    return 'zh';
  }

  /* 应用到文档 */
  function apply(doc, lang) {
    doc.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    doc.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(lang, el.getAttribute('data-i18n'));
    });
    doc.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var i = pair.indexOf(':');
        if (i < 1) return;
        el.setAttribute(pair.slice(0, i).trim(), t(lang, pair.slice(i + 1).trim()));
      });
    });
    root.XD_LANG = lang;
    if (doc.documentElement.classList) doc.documentElement.classList.remove('i18n-wait');
  }

  function set(doc, lang) {
    if (lang !== 'zh' && lang !== 'en') lang = 'zh';
    safeSet(STORE_KEY, lang);
    apply(doc, lang);
    return lang;
  }

  var api = { zh: zh, en: en, t: t, detect: detect, apply: apply, set: set };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XD_I18N = api;
})(typeof window !== 'undefined' ? window : globalThis);
