/* 首页仪表盘 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};

  root.PMPages[''] = {
    render: function (view) {
      var d = PMApp.store.get(), today = PMApp.today(), ym = Core.ymOf(today);
      view.appendChild(h('h2', { class: 'page-title' }, '首页 · ' + today));
      var grid = h('div', { class: 'grid' });

      // 本月排班概览
      var ov = Core.monthOverview(d, ym);
      var c1 = h('div', { class: 'card' }, h('h3', null, '本月排班概览(' + ym + ')'));
      if (!d.staff.length) c1.appendChild(PMUI.emptyBlock('还没有人员,请先到排班表添加', h('a', { href: '#/schedule', class: 'btn btn-primary' }, '去排班')));
      else {
        c1.appendChild(h('div', { class: 'kv' }, h('span', null, '人员数'), h('b', null, ov.staffCount)));
        d.shiftTypes.forEach(function (t) { c1.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(t), h('b', null, ov.totals[t.id] + ' 人天'))); });
        if (!Core.monthHasData(d.schedule[ym], d.shiftTypes)) c1.appendChild(h('p', { class: 'muted' }, '本月尚未排班。'));
        c1.appendChild(h('p', { class: 'muted' }, '按排班表统计(与排班表统计列一致),不含考勤页的手动微调。'));
      }
      grid.appendChild(c1);

      // 今日值班人员
      var duty = Core.dutyOn(d, today);
      var c2 = h('div', { class: 'card' }, h('h3', null, '今日值班人员'));
      if (!d.staff.length) c2.appendChild(PMUI.emptyBlock('暂无人员'));
      else {
        duty.groups.forEach(function (g) {
          c2.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(g.shift), h('span', null, g.names.length ? g.names.join('、') : '—')));
        });
        if (duty.unassigned.length) c2.appendChild(h('div', { class: 'kv' }, h('span', { class: 'muted' }, '未排班'), h('span', null, duty.unassigned.join('、'))));
      }
      grid.appendChild(c2);

      // 档案盒状态统计
      var bs = Core.boxStats(d.boxes);
      var c3 = h('div', { class: 'card' }, h('h3', null, '档案盒状态统计'));
      if (!bs.total) c3.appendChild(PMUI.emptyBlock('还没有档案盒', h('a', { href: '#/boxes', class: 'btn btn-primary' }, '去登记')));
      else {
        var nums = h('div', { class: 'nums' });
        Core.BOX_STATUS.forEach(function (s) { nums.appendChild(h('div', null, h('div', { class: 'big-num' }, bs[s]), h('span', { class: 'tag tag-' + s }, s))); });
        c3.appendChild(nums); c3.appendChild(h('p', { class: 'muted' }, '共 ' + bs.total + ' 盒'));
      }
      grid.appendChild(c3);

      // 最近抽查记录
      var recent = Core.recentInspections(d.inspection.records, 5);
      var c4 = h('div', { class: 'card' }, h('h3', null, '最近抽查记录'));
      if (!recent.length) c4.appendChild(PMUI.emptyBlock('还没有抽查记录', h('a', { href: '#/inspection', class: 'btn btn-primary' }, '去生成')));
      else recent.forEach(function (r) {
        c4.appendChild(h('div', { class: 'kv' }, h('a', { href: '#/inspection?d=' + r.date }, r.date), h('span', null, '已填 ' + r.done + ' / ' + r.total)));
      });
      grid.appendChild(c4);
      view.appendChild(grid);
    }
  };
})(window);
