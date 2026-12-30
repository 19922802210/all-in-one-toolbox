/* 排班表页:月历、点击循环、右键/长按选班次、人员与班次管理、统计、复制上月、导出、打印 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t, tn = Core.tn;
  root.PMPages = root.PMPages || {};

  var ym = PMUI.viewMonth(); // 当前查看的月份:与考勤页共用(PMUI.viewMonth),每次渲染时同步
  var focusKey = null; // 键盘焦点所在格子(人员 id|日),重绘后恢复焦点
  var menuEl = null;
  // 触屏长按弹出菜单后,抬手时浏览器可能补发 click(iOS)或 contextmenu(Android)。
  // 用"吞掉下一次点击/右键"的标记代替原来的固定 600ms 时间窗:菜单弹出后继续按住超过 600ms 再松手时,
  // 原实现会把补发的 click 当成普通点击,既切换了班次又把刚弹出的菜单关掉。
  // 标记在任何新的 pointerdown 时清除,所以不会吞掉用户之后的正常点击。
  var suppressClick = false, suppressCtx = false;

  var menuReturn = null; // 键盘打开菜单时,关闭后把焦点还给原来的格子
  function closeMenu() {
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    menuEl = null;
    if (menuReturn) { var k = menuReturn; menuReturn = null; focusCell(k); }
  }

  // 设置单元格班次
  function setCell(staffId, day, shiftId) {
    PMApp.store.update(function (d) {
      var m = d.schedule[ym] = d.schedule[ym] || {};
      var row = m[staffId] = m[staffId] || {};
      if (shiftId) row[day] = shiftId; else delete row[day];
    });
  }

  // 弹出班次菜单
  function openMenu(x, y, staffId, day, byKeyboard) {
    closeMenu();
    var d = PMApp.store.get();
    var menu = h('div', { class: 'popmenu', role: 'menu' });
    // 菜单弹在手指位置,长按抬手补发的 click 可能落在菜单项上:此时只消费标记,不选班次
    var pick = function (id) { return function () { if (suppressClick) { suppressClick = false; return; } var back = menuReturn; menuReturn = null; closeMenu(); setCell(staffId, day, id); redrawTable(); if (back) focusCell(back); }; };
    d.shiftTypes.forEach(function (st) {
      menu.appendChild(h('button', { type: 'button', role: 'menuitem', onclick: pick(st.id) },
        h('span', { class: 'swatch', style: 'background:' + st.color, 'aria-hidden': 'true' }), Core.shiftName(st)));
    });
    menu.appendChild(h('button', { type: 'button', role: 'menuitem', onclick: pick('') }, h('span', { class: 'swatch' }), t('sched.clear')));
    document.body.appendChild(menu); menuEl = menu;
    var w = menu.offsetWidth, hh = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - hh - 4)) + 'px';
    // 菜单内上下方向键移动
    menu.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(menu.querySelectorAll('button')), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var j = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[j].focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); closeMenu(); }
    });
    if (byKeyboard) { menuReturn = staffId + '|' + day; var first = menu.querySelector('button'); if (first) first.focus(); }
  }
  function cellByKey(k) {
    if (!tableHost || !k) return null;
    var p = k.split('|');
    return tableHost.querySelector('td.cell[data-sid="' + (window.CSS && CSS.escape ? CSS.escape(p[0]) : p[0]) + '"][data-day="' + p[1] + '"]');
  }
  function focusCell(k) { var td = cellByKey(k); if (td) { focusKey = k; td.focus(); } }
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
    // 键盘操作(格子用"漫游 tabindex":整张表只占一个 Tab 位置,方向键在格子间移动)
    table.addEventListener('focusin', function (e) {
      var td = cellOf(e); if (!td) return;
      var k = td.dataset.sid + '|' + td.dataset.day;
      if (k !== focusKey) { var old = cellByKey(focusKey); if (old) old.setAttribute('tabindex', '-1'); focusKey = k; }
      td.setAttribute('tabindex', '0');
    });
    table.addEventListener('keydown', function (e) {
      var td = cellOf(e); if (!td) return;
      var sid = td.dataset.sid, day = +td.dataset.day, k = sid + '|' + day;
      var move = function (target) { if (target) { e.preventDefault(); focusCell(target.dataset.sid + '|' + target.dataset.day); } };
      var row = td.parentNode, cells = Array.prototype.slice.call(row.querySelectorAll('td.cell'));
      var rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr'));
      var ri = rows.indexOf(row);
      var at = function (r, d) { var rr = rows[r]; return rr ? rr.querySelector('td.cell[data-day="' + d + '"]') : null; };
      switch (e.key) {
        case 'ArrowLeft': move(cells[cells.indexOf(td) - 1]); return;
        case 'ArrowRight': move(cells[cells.indexOf(td) + 1]); return;
        case 'ArrowUp': move(at(ri - 1, day)); return;
        case 'ArrowDown': move(at(ri + 1, day)); return;
        case 'Home': move(cells[0]); return;
        case 'End': move(cells[cells.length - 1]); return;
        case 'Enter': case ' ': {
          e.preventDefault();
          var d = PMApp.store.get(), cur = ((d.schedule[ym] || {})[sid] || {})[day];
          setCell(sid, day, Core.nextShiftId(d.shiftTypes, cur)); redrawTable(); focusCell(k); return;
        }
        case 'Delete': case 'Backspace': e.preventDefault(); setCell(sid, day, ''); redrawTable(); focusCell(k); return;
        case 'ContextMenu': case 'F10': {
          if (e.key === 'F10' && !e.shiftKey) return;
          e.preventDefault();
          var r = td.getBoundingClientRect(); openMenu(r.left, r.bottom, sid, day, true); return;
        }
        default:
      }
    });
    table.addEventListener('pointermove', function (e) { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) { clearTimeout(timer); timer = null; } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { table.addEventListener(n, function () { clearTimeout(timer); timer = null; }); });
  }

  function buildTable() {
    var d = PMApp.store.get(), n = Core.daysInMonth(ym), types = d.shiftTypes, m = d.schedule[ym] || {};
    var tr1 = h('tr', null, h('th', { class: 'stick left name', rowspan: 2 }, t('c.name')));
    var tr2 = h('tr');
    for (var i = 1; i <= n; i++) {
      var wd = Core.weekday(ym, i), wk = wd === 0 || wd === 6;
      tr1.appendChild(h('th', { class: 'day' + (wk ? ' wk' : '') }, String(i)));
      tr2.appendChild(h('th', { class: 'day' + (wk ? ' wk' : '') }, Core.weekName(ym, i)));
    }
    types.forEach(function (st) { tr1.appendChild(h('th', { class: 'stat', rowspan: 2 }, Core.shiftName(st))); });
    tr1.appendChild(h('th', { class: 'stat', rowspan: 2 }, t('sched.nightCount')));
    var tbody = h('tbody');
    d.staff.forEach(function (s) {
      var tr = h('tr', null, h('td', { class: 'stick left name' }, s.name));
      for (var i = 1; i <= n; i++) {
        var st = Core.shiftById(types, (m[s.id] || {})[i]);
        var wd = Core.weekday(ym, i), wk = wd === 0 || wd === 6;
        // 班次底色保持用户自定义值,文字颜色按底色亮度自动选深/浅
        // 屏幕上显示班次简称(R29,未设置时取首字;英文界面内置班次为 D/N/R/L);读屏软件读完整的"张三 12 月 3 日 周四 白班"
        var label = Core.cellLabel(s.name, ym, i, st);
        tr.appendChild(h('td', { class: 'cell' + (st ? '' : (wk ? ' wk-empty' : '')), style: st ? PMUI.colorStyle(st.color) : null, dataset: { sid: s.id, day: i },
          title: label, 'aria-label': label, role: 'gridcell', tabindex: (s.id + '|' + i) === focusKey ? 0 : -1 }, st ? Core.shiftAbbr(st) : ''));
      }
      var c = Core.countShifts(m, s.id, types, ym);
      types.forEach(function (st) { tr.appendChild(h('td', { class: 'stat' }, String(c.byShift[st.id]))); });
      tr.appendChild(h('td', { class: 'stat' }, h('b', null, String(c.night))));
      tbody.appendChild(tr);
    });
    var table = h('table', { class: 'tbl sched', role: 'grid', 'aria-label': t('sched.tableAria', { month: Core.I18N.fmtYm(ym) }) }, h('thead', null, tr1, tr2), tbody);
    // 整张表只有一个格子可 Tab 聚焦;记住的格子不在本月(换月、删人)时用第一个格子
    if (!table.querySelector('td.cell[tabindex="0"]')) { var first = table.querySelector('td.cell'); if (first) first.setAttribute('tabindex', '0'); }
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
    if (!d.staff.length) return PMUI.emptyOrProblem(t('sched.empty'), PMUI.button(t('sched.addStaff'), { cls: 'btn-primary' }, openStaffModal));
    var legend = h('div', { class: 'legend' }, h('span', { class: 'muted' }, t('sched.legend')));
    // 设置了简称的班次在图例里注明简称,便于对照格子;英文界面的内置班次用字母简称,也注明
    d.shiftTypes.forEach(function (st) { var c = PMUI.shiftChip(st); if (Core.isAbbr(st.abbr) || Core.I18N.shiftAbbrDefault(st.name)) c.textContent = t('sched.legendAbbr', { name: Core.shiftName(st), abbr: Core.shiftAbbr(st) }); legend.appendChild(c); });
    legend.appendChild(h('span', { class: 'muted no-print' }, t('sched.hint'), h('span', { class: 'kbd-hint' }, t('sched.kbdHint'))));
    var clash = Core.abbrConflicts(d.shiftTypes);
    if (clash.length) frag.appendChild(h('p', { class: 'warn-text no-print' }, t('sched.clashTail', { list: clash.map(function (c) { return t('sched.clash', { abbr: c.abbr, names: c.names.join(t('c.sep')) }); }).join(t('c.sep2')) })));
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
      if (!d.staff.length) body.appendChild(h('p', { class: 'muted' }, t('sched.noStaffYet')));
      d.staff.forEach(function (s, i) {
        var inp = h('input', { class: 'input', value: s.name, maxlength: 20, 'aria-label': t('sched.nameAria') });
        inp.addEventListener('change', function () {
          var v = inp.value.trim();
          if (!v) { PMUI.toast(t('sched.nameEmpty'), 'error'); inp.value = s.name; return; }
          if (PMApp.store.get().staff.some(function (o) { return o.id !== s.id && o.name === v; })) { PMUI.toast(t('sched.dupName'), 'error'); inp.value = s.name; return; }
          PMApp.store.update(function (x) { x.staff.forEach(function (o) { if (o.id === s.id) o.name = v; }); }); redrawTable();
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm', title: t('c.up') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.staff, i, -1); }); draw(); redrawTable(); }),
          PMUI.button('↓', { cls: 'btn-sm', title: t('c.down') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.staff, i, 1); }); draw(); redrawTable(); }),
          PMUI.button(t('c.delete'), { cls: 'btn-sm btn-danger' }, function () {
            return PMUI.confirm({ title: t('sched.delStaffTitle'), message: t('sched.delStaffMsg', { name: s.name }), danger: true, okText: t('c.delete') }).then(function (ok) {
              if (!ok) return;
              PMApp.store.update(function (x) { Core.removeStaff(x, s.id); });
              draw(); redrawTable();
            });
          })));
      });
      var nameInp = h('input', { class: 'input', placeholder: t('sched.newStaff'), maxlength: 20, 'aria-label': t('sched.newStaff') });
      var add = function () {
        var v = nameInp.value.trim(); if (!v) { PMUI.toast(t('sched.enterName'), 'error'); return; }
        if (PMApp.store.get().staff.some(function (s) { return s.name === v; })) { PMUI.toast(t('sched.dupName'), 'error'); return; }
        PMApp.store.update(function (x) { x.staff.push({ id: Core.genId('s'), name: v }); });
        draw(); redrawTable();
      };
      nameInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
      body.appendChild(h('div', { class: 'edit-row' }, nameInp, PMUI.button(t('c.add'), { cls: 'btn-primary' }, add)));
    }
    draw();
    m = PMUI.modal({ title: t('sched.staffBtn'), body: body, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  /* ---------- 班次管理 ---------- */
  function openShiftModal() {
    var body = h('div');
    function draw() {
      PMUI.clear(body);
      var d = PMApp.store.get();
      body.appendChild(h('p', { class: 'muted', style: 'white-space:pre-line' }, t('sched.shiftHelp')));
      var clashHint = h('p', { class: 'warn-text', role: 'status' });
      var updateClash = function () {
        var c = Core.abbrConflicts(PMApp.store.get().shiftTypes);
        clashHint.textContent = c.length ? t('sched.shiftClashTail', { list: c.map(function (x) { return t('sched.shiftClash', { abbr: x.abbr, names: x.names.join(t('c.sep')) }); }).join(t('c.sep2')) }) : '';
      };
      body.appendChild(clashHint); updateClash();
      // 名称框显示的是界面名称(英文界面下内置班次显示 Day/Night/...);没改动时不写回,数据里仍是原来的中文名
      var sameName = function (o, v) { return o.name === v || Core.shiftName(o) === v; };
      d.shiftTypes.forEach(function (st, i) {
        var name = h('input', { class: 'input', value: Core.shiftName(st), maxlength: 8, 'aria-label': t('sched.shiftName') });
        name.addEventListener('change', function () {
          var v = name.value.trim(); if (!v) { PMUI.toast(t('c.nameEmpty'), 'error'); name.value = Core.shiftName(st); return; }
          if (v === Core.shiftName(st)) return;
          if (PMApp.store.get().shiftTypes.some(function (o) { return o.id !== st.id && sameName(o, v); })) { PMUI.toast(t('sched.dupShift'), 'error'); name.value = Core.shiftName(st); return; }
          PMApp.store.update(function (x) { x.shiftTypes.forEach(function (o) { if (o.id === st.id) o.name = v; }); }); st.name = v; abbr.placeholder = Core.shiftAbbr({ name: v }); updateClash(); redrawTable();
        });
        var abbr = h('input', { class: 'input input-abbr', value: Core.isAbbr(st.abbr) ? st.abbr : '', maxlength: Core.ABBR_MAX, placeholder: Core.shiftAbbr({ name: st.name }), 'aria-label': t('sched.abbrAria'), title: t('sched.abbrAria') });
        abbr.addEventListener('change', function () {
          var v = abbr.value.trim();
          if (v && !Core.isAbbr(v)) { PMUI.toast(t('sched.abbrTooLong', { n: Core.ABBR_MAX }), 'error'); abbr.value = Core.isAbbr(st.abbr) ? st.abbr : ''; return; }
          PMApp.store.update(function (x) { x.shiftTypes.forEach(function (o) { if (o.id === st.id) { if (v) o.abbr = v; else delete o.abbr; } }); });
          if (v) st.abbr = v; else delete st.abbr;
          updateClash(); redrawTable();
        });
        var color = h('input', { type: 'color', value: st.color, 'aria-label': t('sched.color') });
        color.addEventListener('change', function () { PMApp.store.update(function (x) { x.shiftTypes[i].color = color.value; }); redrawTable(); });
        var kind = h('select', { class: 'input', 'aria-label': t('sched.kind'), style: 'flex:0 0 auto' });
        Core.KINDS.forEach(function (k) { kind.appendChild(h('option', { value: k, selected: k === st.kind }, Core.kindLabel(k))); });
        kind.addEventListener('change', function () { PMApp.store.update(function (x) { x.shiftTypes[i].kind = kind.value; }); redrawTable(); });
        body.appendChild(h('div', { class: 'edit-row' }, name, abbr, color, kind,
          PMUI.button('↑', { cls: 'btn-sm', title: t('c.up') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.shiftTypes, i, -1); }); draw(); redrawTable(); }),
          PMUI.button('↓', { cls: 'btn-sm', title: t('c.down') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.shiftTypes, i, 1); }); draw(); redrawTable(); }),
          PMUI.button(t('c.delete'), { cls: 'btn-sm btn-danger' }, function () {
            var cur = PMApp.store.get();
            if (cur.shiftTypes.length <= 1) { PMUI.toast(t('sched.keepOne'), 'error'); return; }
            var u = Core.shiftUsage(cur, st.id);
            var msg = u.cells
              ? t('sched.delShiftUsed', { name: Core.shiftName(st), months: tn('n.months', u.months.length), list: u.months.slice(0, 6).join(t('c.sep')) + (u.months.length > 6 ? t('c.etc') : ''), cells: tn('n.cells', u.cells) })
              : t('sched.delShiftUnused', { name: Core.shiftName(st) });
            return PMUI.confirm({ title: t('sched.delShiftTitle'), message: msg, danger: true, okText: t('c.delete') }).then(function (ok) {
              if (!ok) return;
              PMApp.store.update(function (x) { Core.removeShiftType(x, st.id); });
              draw(); redrawTable();
            });
          })));
      });
      var nm = h('input', { class: 'input', placeholder: t('sched.newShiftPh'), maxlength: 8, 'aria-label': t('sched.newShift') });
      var kd = h('select', { class: 'input', 'aria-label': t('sched.newShiftKind'), style: 'flex:0 0 auto' });
      Core.KINDS.forEach(function (k) { kd.appendChild(h('option', { value: k }, Core.kindLabel(k))); });
      body.appendChild(h('div', { class: 'edit-row' }, nm, kd, PMUI.button(t('sched.addShift'), { cls: 'btn-primary' }, function () {
        var v = nm.value.trim(); if (!v) { PMUI.toast(t('sched.enterShift'), 'error'); return; }
        if (PMApp.store.get().shiftTypes.some(function (o) { return sameName(o, v); })) { PMUI.toast(t('sched.dupShift'), 'error'); return; }
        PMApp.store.update(function (x) { x.shiftTypes.push({ id: Core.genId('t'), name: v, color: Core.DEFAULT_COLOR, kind: kd.value }); });
        draw(); redrawTable();
      })));
    }
    draw();
    PMUI.modal({ title: t('sched.shiftTypes'), body: body, wide: true, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  /* ---------- 复制上月、导出 ---------- */
  function copyPrev() {
    var d = PMApp.store.get(), prev = Core.prevMonth(ym);
    if (!d.staff.length) { PMUI.toast(t('sched.addStaffFirst'), 'error'); return; }
    if (!Core.monthHasData(d.schedule[prev], d.shiftTypes)) { PMUI.toast(t('sched.noPrevData', { ym: prev }), 'error'); return; }
    var go = function () {
      var res;
      PMApp.store.update(function (x) {
        res = Core.copyMonthSchedule(x.schedule[prev], x.staff.map(function (s) { return s.id; }), ym, x.shiftTypes, prev);
        x.schedule[ym] = res.month;
      });
      var msg = tn('sched.copied', res.cells, { from: prev });
      if (res.dropped) msg += t('sched.copyDropped', { from: prev, days: res.droppedDays.join(t('c.sep')), n: res.dropped });
      if (res.blankDays.length) msg += t('sched.copyBlank', { range: res.blankDays[0] + (res.blankDays.length > 1 ? '-' + res.blankDays[res.blankDays.length - 1] : '') });
      PMUI.toast(msg, res.dropped || res.blankDays.length ? 'info' : 'success');
      redrawTable();
    };
    if (Core.monthHasData(d.schedule[ym], d.shiftTypes)) {
      var hasAdj = Object.keys((d.adjustments || {})[ym] || {}).length > 0;
      return PMUI.confirm({ title: t('sched.overwriteTitle'), message: t('sched.overwriteMsg', { from: prev, to: ym }) + (hasAdj ? t('sched.overwriteAdj') : ''), danger: true, okText: t('sched.overwriteOk') }).then(function (ok) { if (ok) go(); });
    }
    go();
  }
  function exportXlsx() {
    var d = PMApp.store.get();
    if (!d.staff.length) { PMUI.toast(t('c.noExport'), 'error'); return; }
    PMUI.downloadXlsx([PMExport.scheduleSheet(d, ym)], t('sched.file', { ym: ym }));
    PMUI.toast(t('sched.exported'), 'success');
  }

  root.PMPages.schedule = {
    render: function (view) {
      PMUI.takeMonthFromHash(); ym = PMUI.viewMonth();
      view.appendChild(h('h2', { class: 'page-title' }, t('sched.title')));
      view.appendChild(h('div', { class: 'print-only' }, t('sched.printTitle', { month: Core.I18N.fmtYm(ym) })));
      view.appendChild(h('div', { class: 'toolbar' },
        PMUI.monthBar(ym, function (v) { PMUI.setViewMonth(v); PMApp.refresh(); }),
        h('span', { class: 'spacer' }),
        h('a', { href: '#/attendance?m=' + ym, class: 'btn' }, t('sched.viewAtt')),
        PMUI.button(t('sched.staffBtn'), {}, openStaffModal),
        PMUI.button(t('sched.shiftTypes'), {}, openShiftModal),
        PMUI.button(t('sched.copyPrev'), {}, copyPrev),
        PMUI.button(t('c.exportXlsx'), { cls: 'btn-primary' }, exportXlsx),
        PMUI.button(t('c.print'), {}, function () { window.print(); })));
      tableHost = h('div'); tableHost.appendChild(buildContent());
      view.appendChild(tableHost);
    },
    getMonth: function () { return PMUI.viewMonth(); },
    setMonth: function (v) { PMUI.setViewMonth(v); }
  };
})(window);
