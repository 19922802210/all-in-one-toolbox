/* 排班表页:月历、点击循环、右键/长按选班次、人员与班次管理、统计、复制上月、导出、打印 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};

  var ym = Core.fmtDate(new Date()).slice(0, 7); // 当前查看的月份(跨重绘保留)
  var menuEl = null;
  // 触屏长按弹出菜单后,抬手时浏览器可能补发 click(iOS)或 contextmenu(Android)。
  // 用"吞掉下一次点击/右键"的标记代替原来的固定 600ms 时间窗:菜单弹出后继续按住超过 600ms 再松手时,
  // 原实现会把补发的 click 当成普通点击,既切换了班次又把刚弹出的菜单关掉。
  // 标记在任何新的 pointerdown 时清除,所以不会吞掉用户之后的正常点击。
  var suppressClick = false, suppressCtx = false;

  function closeMenu() { if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl); menuEl = null; }

  // 设置单元格班次
  function setCell(staffId, day, shiftId) {
    PMApp.store.update(function (d) {
      var m = d.schedule[ym] = d.schedule[ym] || {};
      var row = m[staffId] = m[staffId] || {};
      if (shiftId) row[day] = shiftId; else delete row[day];
    });
  }

  // 弹出班次菜单
  function openMenu(x, y, staffId, day) {
    closeMenu();
    var d = PMApp.store.get();
    var menu = h('div', { class: 'popmenu', role: 'menu' });
    // 菜单弹在手指位置,长按抬手补发的 click 可能落在菜单项上:此时只消费标记,不选班次
    var pick = function (id) { return function () { if (suppressClick) { suppressClick = false; return; } closeMenu(); setCell(staffId, day, id); redrawTable(); }; };
    d.shiftTypes.forEach(function (t) {
      menu.appendChild(h('button', { type: 'button', role: 'menuitem', onclick: pick(t.id) },
        h('span', { class: 'swatch', style: 'background:' + t.color, 'aria-hidden': 'true' }), t.name));
    });
    menu.appendChild(h('button', { type: 'button', role: 'menuitem', onclick: pick('') }, h('span', { class: 'swatch' }), '清空'));
    document.body.appendChild(menu); menuEl = menu;
    var w = menu.offsetWidth, hh = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - hh - 4)) + 'px';
  }
  document.addEventListener('click', function (e) {
    if (suppressClick) return; // 长按抬手补发的 click 不关闭刚弹出的菜单(由格子或菜单项的 click 处理器消费标记)
    if (menuEl && !menuEl.contains(e.target)) closeMenu();
  }, true);
  // 任何新的按下都表示上一次长按已结束:清掉标记,避免浏览器没有补发 click 时吞掉用户下一次正常点击
  document.addEventListener('pointerdown', function () { suppressClick = false; suppressCtx = false; }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('hashchange', closeMenu);

  var tableHost = null;

  // 绑定表格交互:点击循环、右键、长按
  function bindTable(table) {
    var timer = null, sx = 0, sy = 0;
    var cellOf = function (e) { return e.target.closest ? e.target.closest('td.cell') : null; };
    table.addEventListener('click', function (e) {
      var td = cellOf(e); if (!td) return;
      if (suppressClick) { suppressClick = false; return; } // 长按后抬手补发的点击忽略
      var d = PMApp.store.get(), cur = ((d.schedule[ym] || {})[td.dataset.sid] || {})[td.dataset.day];
      setCell(td.dataset.sid, +td.dataset.day, Core.nextShiftId(d.shiftTypes, cur));
      redrawTable();
    });
    table.addEventListener('contextmenu', function (e) {
      var td = cellOf(e); if (!td) return;
      e.preventDefault();
      if (suppressCtx) { suppressCtx = false; return; } // 触屏长按已弹出菜单,浏览器补发的右键忽略
      // Android 可能在我们的 500ms 计时到之前就发出 contextmenu:取消计时,由这里弹菜单,并吞掉抬手的 click
      if (timer) { clearTimeout(timer); timer = null; suppressClick = true; }
      openMenu(e.clientX, e.clientY, td.dataset.sid, +td.dataset.day);
    });
    table.addEventListener('pointerdown', function (e) {
      var td = cellOf(e); if (!td || e.pointerType === 'mouse') return;
      sx = e.clientX; sy = e.clientY; clearTimeout(timer);
      timer = setTimeout(function () { timer = null; suppressClick = true; suppressCtx = true; openMenu(sx, sy, td.dataset.sid, +td.dataset.day); }, 500);
    });
    table.addEventListener('pointermove', function (e) { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) { clearTimeout(timer); timer = null; } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { table.addEventListener(n, function () { clearTimeout(timer); timer = null; }); });
  }

  function buildTable() {
    var d = PMApp.store.get(), n = Core.daysInMonth(ym), types = d.shiftTypes, m = d.schedule[ym] || {};
    var tr1 = h('tr', null, h('th', { class: 'stick left name', rowspan: 2 }, '姓名'));
    var tr2 = h('tr');
    for (var i = 1; i <= n; i++) {
      var wd = Core.weekday(ym, i), wk = wd === 0 || wd === 6;
      tr1.appendChild(h('th', { class: 'day' + (wk ? ' wk' : '') }, String(i)));
      tr2.appendChild(h('th', { class: 'day' + (wk ? ' wk' : '') }, Core.weekName(ym, i)));
    }
    types.forEach(function (t) { tr1.appendChild(h('th', { class: 'stat', rowspan: 2 }, t.name)); });
    tr1.appendChild(h('th', { class: 'stat', rowspan: 2 }, '夜班次数'));
    var tbody = h('tbody');
    d.staff.forEach(function (s) {
      var tr = h('tr', null, h('td', { class: 'stick left name' }, s.name));
      for (var i = 1; i <= n; i++) {
        var t = Core.shiftById(types, (m[s.id] || {})[i]);
        var wd = Core.weekday(ym, i), wk = wd === 0 || wd === 6;
        // 班次底色保持用户自定义值,文字颜色按底色亮度自动选深/浅
        tr.appendChild(h('td', { class: 'cell' + (t ? '' : (wk ? ' wk-empty' : '')), style: t ? PMUI.colorStyle(t.color) : null, dataset: { sid: s.id, day: i }, title: t ? t.name : '未排班' }, t ? t.name.slice(0, 1) : ''));
      }
      var c = Core.countShifts(m, s.id, types, ym);
      types.forEach(function (t) { tr.appendChild(h('td', { class: 'stat' }, String(c.byShift[t.id]))); });
      tr.appendChild(h('td', { class: 'stat' }, h('b', null, String(c.night))));
      tbody.appendChild(tr);
    });
    var table = h('table', { class: 'tbl sched' }, h('thead', null, tr1, tr2), tbody);
    bindTable(table);
    return table;
  }

  function redrawTable() {
    var wrap = tableHost.querySelector('.table-wrap'); var sl = wrap ? wrap.scrollLeft : 0, st = wrap ? wrap.scrollTop : 0;
    PMUI.clear(tableHost);
    tableHost.appendChild(buildContent());
    var w2 = tableHost.querySelector('.table-wrap'); if (w2) { w2.scrollLeft = sl; w2.scrollTop = st; }
  }
  function buildContent() {
    return PMUI.section(buildContentInner);
  }
  function buildContentInner() {
    var d = PMApp.store.get(), frag = h('div');
    if (!d.staff.length) return PMUI.emptyOrProblem('还没有人员。先添加人员,再点击格子排班。', PMUI.button('添加人员', { cls: 'btn-primary' }, openStaffModal));
    var legend = h('div', { class: 'legend' }, h('span', { class: 'muted' }, '图例:'));
    d.shiftTypes.forEach(function (t) { legend.appendChild(PMUI.shiftChip(t)); });
    legend.appendChild(h('span', { class: 'muted no-print' }, '点击格子切换;右键或长按选择班次。'));
    frag.appendChild(legend);
    frag.appendChild(h('div', { class: 'table-wrap' }, buildTable()));
    return frag;
  }

  /* ---------- 人员管理 ---------- */
  function openStaffModal() {
    var body = h('div'), m;
    function draw() {
      PMUI.clear(body);
      var d = PMApp.store.get();
      if (!d.staff.length) body.appendChild(h('p', { class: 'muted' }, '暂无人员。'));
      d.staff.forEach(function (s, i) {
        var inp = h('input', { class: 'input', value: s.name, maxlength: 20, 'aria-label': '姓名' });
        inp.addEventListener('change', function () {
          var v = inp.value.trim();
          if (!v) { PMUI.toast('姓名不能为空', 'error'); inp.value = s.name; return; }
          if (PMApp.store.get().staff.some(function (o) { return o.id !== s.id && o.name === v; })) { PMUI.toast('已有同名人员,请加以区分(如 张三2)', 'error'); inp.value = s.name; return; }
          PMApp.store.update(function (x) { x.staff.forEach(function (o) { if (o.id === s.id) o.name = v; }); }); redrawTable();
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm', title: '上移' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.staff, i, -1); }); draw(); redrawTable(); }),
          PMUI.button('↓', { cls: 'btn-sm', title: '下移' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.staff, i, 1); }); draw(); redrawTable(); }),
          PMUI.button('删除', { cls: 'btn-sm btn-danger' }, function () {
            return PMUI.confirm({ title: '删除人员', message: '删除「' + s.name + '」会同时删除其所有月份的排班与考勤微调,无法恢复。', danger: true, okText: '删除' }).then(function (ok) {
              if (!ok) return;
              PMApp.store.update(function (x) { Core.removeStaff(x, s.id); });
              draw(); redrawTable();
            });
          })));
      });
      var nameInp = h('input', { class: 'input', placeholder: '新人员姓名', maxlength: 20, 'aria-label': '新人员姓名' });
      var add = function () {
        var v = nameInp.value.trim(); if (!v) { PMUI.toast('请输入姓名', 'error'); return; }
        if (PMApp.store.get().staff.some(function (s) { return s.name === v; })) { PMUI.toast('已有同名人员,请加以区分(如 张三2)', 'error'); return; }
        PMApp.store.update(function (x) { x.staff.push({ id: Core.genId('s'), name: v }); });
        draw(); redrawTable();
      };
      nameInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
      body.appendChild(h('div', { class: 'edit-row' }, nameInp, PMUI.button('添加', { cls: 'btn-primary' }, add)));
    }
    draw();
    m = PMUI.modal({ title: '人员管理', body: body, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  /* ---------- 班次管理 ---------- */
  function openShiftModal() {
    var body = h('div');
    function draw() {
      PMUI.clear(body);
      var d = PMApp.store.get();
      body.appendChild(h('p', { class: 'muted' }, '名称和颜色可随意改。"统计类别"决定天数算作白班类、夜班类(两者都计入出勤)、休息还是请假;改名、改色不影响统计,改统计类别会影响所有月份的统计。格子里只显示名称的第一个字,建议各班次首字不同。'));
      d.shiftTypes.forEach(function (t, i) {
        var name = h('input', { class: 'input', value: t.name, maxlength: 8, 'aria-label': '班次名称' });
        name.addEventListener('change', function () {
          var v = name.value.trim(); if (!v) { PMUI.toast('名称不能为空', 'error'); name.value = t.name; return; }
          if (PMApp.store.get().shiftTypes.some(function (o) { return o.id !== t.id && o.name === v; })) { PMUI.toast('已有同名班次', 'error'); name.value = t.name; return; }
          PMApp.store.update(function (x) { x.shiftTypes.forEach(function (o) { if (o.id === t.id) o.name = v; }); }); redrawTable();
        });
        var color = h('input', { type: 'color', value: t.color, 'aria-label': '班次颜色' });
        color.addEventListener('change', function () { PMApp.store.update(function (x) { x.shiftTypes[i].color = color.value; }); redrawTable(); });
        var kind = h('select', { class: 'input', 'aria-label': '统计类别', style: 'flex:0 0 auto' });
        Core.KINDS.forEach(function (k) { kind.appendChild(h('option', { value: k, selected: k === t.kind }, Core.KIND_NAME[k])); });
        kind.addEventListener('change', function () { PMApp.store.update(function (x) { x.shiftTypes[i].kind = kind.value; }); redrawTable(); });
        body.appendChild(h('div', { class: 'edit-row' }, name, color, kind,
          PMUI.button('↑', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.shiftTypes, i, -1); }); draw(); redrawTable(); }),
          PMUI.button('↓', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.shiftTypes, i, 1); }); draw(); redrawTable(); }),
          PMUI.button('删除', { cls: 'btn-sm btn-danger' }, function () {
            var cur = PMApp.store.get();
            if (cur.shiftTypes.length <= 1) { PMUI.toast('至少保留一个班次', 'error'); return; }
            var u = Core.shiftUsage(cur, t.id);
            var msg = u.cells
              ? '「' + t.name + '」在 ' + u.months.length + ' 个月份(' + u.months.slice(0, 6).join('、') + (u.months.length > 6 ? ' 等' : '') + ')共 ' + u.cells + ' 个格子里使用。删除后这些格子(包括历史月份)会变为空白,对应的排班统计和考勤自动值也会减少,无法恢复。\n如果只是不再使用,建议保留该班次。'
              : '「' + t.name + '」没有被任何格子使用,可以放心删除。';
            return PMUI.confirm({ title: '删除班次', message: msg, danger: true, okText: '删除' }).then(function (ok) {
              if (!ok) return;
              PMApp.store.update(function (x) { Core.removeShiftType(x, t.id); });
              draw(); redrawTable();
            });
          })));
      });
      var nm = h('input', { class: 'input', placeholder: '新班次名称(如 中班)', maxlength: 8, 'aria-label': '新班次名称' });
      var kd = h('select', { class: 'input', 'aria-label': '新班次统计类别', style: 'flex:0 0 auto' });
      Core.KINDS.forEach(function (k) { kd.appendChild(h('option', { value: k }, Core.KIND_NAME[k])); });
      body.appendChild(h('div', { class: 'edit-row' }, nm, kd, PMUI.button('添加班次', { cls: 'btn-primary' }, function () {
        var v = nm.value.trim(); if (!v) { PMUI.toast('请输入班次名称', 'error'); return; }
        if (PMApp.store.get().shiftTypes.some(function (o) { return o.name === v; })) { PMUI.toast('已有同名班次', 'error'); return; }
        PMApp.store.update(function (x) { x.shiftTypes.push({ id: Core.genId('t'), name: v, color: Core.DEFAULT_COLOR, kind: kd.value }); });
        draw(); redrawTable();
      })));
    }
    draw();
    PMUI.modal({ title: '班次类型', body: body, wide: true, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  /* ---------- 复制上月、导出 ---------- */
  function copyPrev() {
    var d = PMApp.store.get(), prev = Core.prevMonth(ym);
    if (!d.staff.length) { PMUI.toast('请先添加人员', 'error'); return; }
    if (!Core.monthHasData(d.schedule[prev], d.shiftTypes)) { PMUI.toast(prev + ' 没有排班数据可复制', 'error'); return; }
    var go = function () {
      var res;
      PMApp.store.update(function (x) {
        res = Core.copyMonthSchedule(x.schedule[prev], x.staff.map(function (s) { return s.id; }), ym, x.shiftTypes, prev);
        x.schedule[ym] = res.month;
      });
      var msg = '已从 ' + prev + ' 复制 ' + res.cells + ' 个格子(按日号对应)。';
      if (res.dropped) msg += prev + ' 的 ' + res.droppedDays.join('、') + ' 日在本月不存在,这 ' + res.dropped + ' 格未复制。';
      if (res.blankDays.length) msg += '本月 ' + res.blankDays[0] + (res.blankDays.length > 1 ? '-' + res.blankDays[res.blankDays.length - 1] : '') + ' 日上月没有对应日期,请手动排班。';
      PMUI.toast(msg, res.dropped || res.blankDays.length ? 'info' : 'success');
      redrawTable();
    };
    if (Core.monthHasData(d.schedule[ym], d.shiftTypes)) {
      var hasAdj = Object.keys((d.adjustments || {})[ym] || {}).length > 0;
      return PMUI.confirm({ title: '覆盖本月排班', message: ym + ' 已有排班,复制会覆盖本月全部格子,是否继续?' + (hasAdj ? '\n本月已有考勤微调,覆盖后请到考勤统计页核对。' : ''), danger: true, okText: '覆盖' }).then(function (ok) { if (ok) go(); });
    }
    go();
  }
  function exportXlsx() {
    var d = PMApp.store.get();
    if (!d.staff.length) { PMUI.toast('没有人员,无可导出内容', 'error'); return; }
    PMUI.downloadXlsx([PMExport.scheduleSheet(d, ym)], '排班表-' + ym + '.xlsx');
    PMUI.toast('已导出排班表', 'success');
  }

  root.PMPages.schedule = {
    render: function (view) {
      view.appendChild(h('h2', { class: 'page-title' }, '排班表'));
      view.appendChild(h('div', { class: 'print-only' }, ym.replace('-', ' 年 ') + ' 月 安全部排班表'));
      view.appendChild(h('div', { class: 'toolbar' },
        PMUI.monthBar(ym, function (v) { ym = v; PMApp.refresh(); }),
        h('span', { class: 'spacer' }),
        PMUI.button('人员管理', {}, openStaffModal),
        PMUI.button('班次类型', {}, openShiftModal),
        PMUI.button('复制上月', {}, copyPrev),
        PMUI.button('导出 Excel', { cls: 'btn-primary' }, exportXlsx),
        PMUI.button('打印', {}, function () { window.print(); })));
      tableHost = h('div'); tableHost.appendChild(buildContent());
      view.appendChild(tableHost);
    },
    getMonth: function () { return ym; },
    setMonth: function (v) { ym = v; }
  };
})(window);
