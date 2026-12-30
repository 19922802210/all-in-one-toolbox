/* 首页仪表盘 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};

  // 每张卡片单独渲染:某张出错只在该卡片显示错误和重试
  function card(title, fill) {
    var c = h('div', { class: 'card' }, h('h3', null, title));
    c.appendChild(PMUI.section(function () { var box = h('div'); fill(box); return box; }));
    return c;
  }
  function link(href, text) { return h('a', { href: href, class: 'btn btn-primary' }, text); }

  root.PMPages[''] = {
    render: function (view) {
      var d = PMApp.store.get(), today = PMApp.today(), ym = Core.ymOf(today);
      view.appendChild(h('h2', { class: 'page-title' }, '首页 · ' + today));
      // 全新使用(没有人员也没有档案盒):提供载入演示数据
      if (!d.staff.length && !d.boxes.length && PMApp.store.state().mode === 'local') {
        view.appendChild(h('div', { class: 'card', style: 'margin-bottom:var(--sp-3)' }, PMUI.emptyBlock('这里还没有任何数据。可以先载入演示数据(张三、李四的本月排班和示例档案盒)看看效果,之后在"数据与设置"清空。',
          [PMUI.button('载入演示数据', { cls: 'btn-primary' }, function () { return PMPages.data.loadDemo(); }), h('a', { href: '#/schedule', class: 'btn' }, '直接开始排班')])));
      }
      var grid = h('div', { class: 'grid' });

      // 本月排班概览
      grid.appendChild(card('本月排班概览(' + ym + ')', function (c1) {
        if (!d.staff.length) { c1.appendChild(PMUI.emptyOrProblem('还没有人员,请先到排班表添加', link('#/schedule?m=' + ym, '去排班'))); return; }
        var ov = Core.monthOverview(d, ym);
        c1.appendChild(h('div', { class: 'kv' }, h('span', null, '人员数'), h('b', null, ov.staffCount)));
        d.shiftTypes.forEach(function (t) { c1.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(t), h('b', null, ov.totals[t.id] + ' 人天'))); });
        if (!Core.monthHasData(d.schedule[ym], d.shiftTypes)) c1.appendChild(h('p', { class: 'muted' }, '本月尚未排班。'));
        c1.appendChild(h('p', { class: 'muted' }, '"人天"是本月所有人员该班次的天数相加。按排班表统计(与排班表统计列一致),不含考勤页的手动微调。'));
        c1.appendChild(h('a', { href: '#/schedule?m=' + ym }, '查看 ' + ym + ' 排班表'));
      }));

      // 今日值班人员
      grid.appendChild(card('今日值班人员', function (c2) {
        if (!d.staff.length) { c2.appendChild(PMUI.emptyOrProblem('暂无人员', link('#/schedule?m=' + ym, '去添加人员'))); return; }
        // R28:凌晨 0-8 点额外显示昨晚开始的夜班(排班仍按自然日记录,下面"今日"各行口径不变)
        var night = Core.lastNightDuty(d, new Date());
        if (night) {
          var who = night.groups.length > 1
            ? night.groups.map(function (g) { return g.shift.name + ' ' + (g.names.length ? g.names.join('、') : '—'); }).join(';')
            : (night.names.length ? night.names.join('、') : '无人排夜班');
          c2.appendChild(h('div', { class: 'kv kv-night' }, h('b', null, '昨晚夜班(' + night.date.slice(5) + ')'), h('span', null, who)));
        }
        var duty = Core.dutyOn(d, today);
        duty.groups.forEach(function (g) {
          c2.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(g.shift), h('span', null, g.names.length ? g.names.join('、') : '—')));
        });
        if (duty.unassigned.length) c2.appendChild(h('div', { class: 'kv' }, h('span', { class: 'muted' }, '未排班'), h('span', null, duty.unassigned.join('、'))));
        c2.appendChild(h('p', { class: 'muted' }, '按排班表 ' + today + ' 这一天的格子显示;夜班记在开始的那一天。' + (night ? '现在是凌晨,上面另列了昨晚开始的夜班。' : '')));
      }));

      // 档案盒状态统计
      grid.appendChild(card('档案盒状态统计', function (c3) {
        var bs = Core.boxStats(d.boxes);
        if (!bs.total) { c3.appendChild(PMUI.emptyOrProblem('还没有档案盒', link('#/boxes', '去登记'))); return; }
        var nums = h('div', { class: 'nums' });
        Core.BOX_STATUS.forEach(function (s) { nums.appendChild(h('div', null, h('div', { class: 'big-num' }, bs[s]), h('span', { class: 'tag tag-' + s }, s))); });
        c3.appendChild(nums); c3.appendChild(h('p', { class: 'muted' }, '共 ' + bs.total + ' 盒'));
      }));

      // 最近抽查记录
      grid.appendChild(card('最近抽查记录', function (c4) {
        var recent = Core.recentInspections(d.inspection.records, 5);
        if (!recent.length) { c4.appendChild(PMUI.emptyOrProblem('还没有抽查记录', link('#/inspection', '去生成'))); return; }
        recent.forEach(function (r) {
          c4.appendChild(h('div', { class: 'kv' }, h('a', { href: '#/inspection?d=' + r.date }, r.date), h('span', null, '已填 ' + r.done + ' / ' + r.total)));
        });
        c4.appendChild(h('p', { class: 'muted' }, '"已填"按"情况"一栏填写了内容的行数计算。'));
      }));
      view.appendChild(grid);
    }
  };
})(window);
