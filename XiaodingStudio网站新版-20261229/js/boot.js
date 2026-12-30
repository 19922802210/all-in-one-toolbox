/* 首屏前执行(在 <head> 中同步加载,位于样式表之前):
   1. 去掉 no-js 标记;
   2. 设置主题(本地记忆 > 系统偏好),存储不可用时只跟随系统;
   3. 提前确定语言并写入 <html lang>;若不是 HTML 预置的中文,先隐藏页面,
      等 main.js 套用字典后再显示,避免中文闪一下再变英文。
   任何一步失败都不能让页面一直隐藏:DOMContentLoaded 与超时都会兜底取消隐藏。
   外部文件而非内联脚本,是为了让 CSP 不需要 'unsafe-inline'。 */
(function () {
  'use strict';
  var d = document.documentElement;
  d.className = d.className.replace(/(^|\s)no-js(\s|$)/, ' ').trim();

  var t = null;
  try { t = localStorage.getItem('xd-theme'); } catch (e) { /* 存储不可用 */ }
  if (t !== 'light' && t !== 'dark') {
    t = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  d.setAttribute('data-theme', t);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#0f1013' : '#faf9f6');

  var I = window.XD_I18N;
  if (!I) return;
  var lang = I.detect();
  d.lang = lang === 'en' ? 'en' : 'zh-CN';
  if (lang !== 'zh') {
    d.classList.add('i18n-wait');
    var show = function () { d.classList.remove('i18n-wait'); };
    document.addEventListener('DOMContentLoaded', show);
    setTimeout(show, 3000);
  }
})();
