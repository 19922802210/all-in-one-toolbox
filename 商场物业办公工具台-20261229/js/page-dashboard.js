/* 首页仪表盘 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t, tn = Core.tn;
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
      view.appendChild(h('h2', { class: 'page-title' }, t('dash.title', { date: today })));
      // 全新使用(没有人员也没有档案盒):提供载入演示数据
      if (!d.staff.length && !d.boxes.length && PMApp.store.state().mode === 'local') {
        view.appendChild(h('div', { class: 'card', style: 'margin-bottom:var(--sp-3)' }, PMUI.emptyBlock(t('dash.empty'),
          [PMUI.button(t('c.loadDemo'), { cls: 'btn-primary' }, function () { return PMPages.data.loadDemo(); }), h('a', { href: '#/schedule', class: 'btn' }, t('dash.startSched'))])));
      }
      var grid = h('div', { class: 'grid' });

      // 本月排班概览
      grid.appendChild(card(t('dash.ovTitle', { ym: ym }), function (c1) {
        if (!d.staff.length) { c1.appendChild(PMUI.emptyOrProblem(t('c.noStaff'), link('#/schedule?m=' + ym, t('dash.goSched')))); return; }
        var ov = Core.monthOverview(d, ym);
        c1.appendChild(h('div', { class: 'kv' }, h('span', null, t('dash.staffCount')), h('b', null, ov.staffCount)));
        d.shiftTypes.forEach(function (st) { c1.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(st), h('b', null, tn('dash.personDays', ov.totals[st.id])))); });
        if (!Core.monthHasData(d.schedule[ym], d.shiftTypes)) c1.appendChild(h('p', { class: 'muted' }, t('dash.notScheduled')));
        c1.appendChild(h('p', { class: 'muted' }, t('dash.personDaysNote')));
        c1.appendChild(h('a', { href: '#/schedule?m=' + ym }, t('dash.viewSched', { ym: ym })));
      }));

      // 今日值班人员
      grid.appendChild(card(t('dash.dutyTitle'), function (c2) {
        if (!d.staff.length) { c2.appendChild(PMUI.emptyOrProblem(t('dash.noStaffShort'), link('#/schedule?m=' + ym, t('dash.addStaff')))); return; }
        // R28:凌晨 0-8 点额外显示昨晚开始的夜班(排班仍按自然日记录,下面"今日"各行口径不变)
        var night = Core.lastNightDuty(d, new Date());
        var sep = t('c.sep');
        if (night) {
          var who = night.groups.length > 1
            ? night.groups.map(function (g) { return Core.shiftName(g.shift) + ' ' + (g.names.length ? g.names.join(sep) : '—'); }).join(t('c.sep2'))
            : (night.names.length ? night.names.join(sep) : t('dash.noNight'));
          c2.appendChild(h('div', { class: 'kv kv-night' }, h('b', null, t('dash.lastNight', { date: night.date.slice(5) })), h('span', null, who)));
        }
        var duty = Core.dutyOn(d, today);
        duty.groups.forEach(function (g) {
          c2.appendChild(h('div', { class: 'kv' }, PMUI.shiftChip(g.shift), h('span', null, g.names.length ? g.names.join(sep) : '—')));
        });
        if (duty.unassigned.length) c2.appendChild(h('div', { class: 'kv' }, h('span', { class: 'muted' }, t('c.unassigned')), h('span', null, duty.unassigned.join(sep))));
        c2.appendChild(h('p', { class: 'muted' }, t('dash.dutyNote', { date: today }) + (night ? t('dash.dutyNoteNight') : '')));
      }));

      // 档案盒状态统计
      grid.appendChild(card(t('dash.boxTitle'), function (c3) {
        var bs = Core.boxStats(d.boxes);
        if (!bs.total) { c3.appendChild(PMUI.emptyOrProblem(t('dash.noBoxes'), link('#/boxes', t('dash.gotoBoxes')))); return; }
        var nums = h('div', { class: 'nums' });
        Core.BOX_STATUS.forEach(function (s) { nums.appendChild(h('div', null, h('div', { class: 'big-num' }, bs[s]), h('span', { class: 'tag tag-' + s }, Core.statusLabel(s)))); });
        c3.appendChild(nums); c3.appendChild(h('p', { class: 'muted' }, tn('dash.boxTotal', bs.total)));
      }));

      // 最近抽查记录
      grid.appendChild(card(t('dash.inspTitle'), function (c4) {
        var recent = Core.recentInspections(d.inspection.records, 5);
        if (!recent.length) { c4.appendChild(PMUI.emptyOrProblem(t('dash.noInsp'), link('#/inspection', t('dash.gotoInsp')))); return; }
        recent.forEach(function (r) {
          c4.appendChild(h('div', { class: 'kv' }, h('a', { href: '#/inspection?d=' + r.date }, r.date), h('span', null, t('c.filled', { done: r.done, total: r.total }))));
        });
        c4.appendChild(h('p', { class: 'muted' }, t('dash.filledNote')));
      }));
      view.appendChild(grid);
    }
  };
})(window);
