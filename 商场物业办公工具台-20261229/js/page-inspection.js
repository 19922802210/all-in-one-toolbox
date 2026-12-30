/* 夜间抽查表页:按日期生成、点位/时间段维护、手填、历史、导出、打印 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t, tn = Core.tn;
  root.PMPages = root.PMPages || {};
  var date = null;

  // 从地址 #/inspection?d=YYYY-MM-DD 读取日期(首页"最近抽查"链接使用)
  function dateFromHash() {
    var m = location.hash.match(/[?&]d=(\d{4}-\d{2}-\d{2})/);
    return m && Core.isDateStr(m[1]) ? m[1] : null;
  }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }

  function generate() {
    flushPending();
    var ins0 = PMApp.store.get().inspection, old0 = ins0.records[date];
    var write = function () {
      PMApp.store.update(function (d) {
        var ins = d.inspection, old = ins.records[date];
        ins.records[date] = { rows: Core.buildInspectionRows(ins.slots, ins.points, old && old.rows), updatedAt: Date.now() };
      });
      PMApp.refresh();
    };
    if (!old0) { write(); return; }
    // 已有记录:先预演,没有要补的行就不改动记录
    var plan = Core.inspectionFillPlan(ins0.slots, ins0.points, old0.rows);
    if (!plan.addedRows) { PMUI.toast(t('insp.complete', { date: date }), 'info'); return; }
    var what = t('insp.what', { pts: tn('n.points', plan.addedPoints.length), list: plan.addedPoints.slice(0, 5).map(Core.pointName).join(t('c.sep')) + (plan.addedPoints.length > 5 ? t('c.etc') : ''), rows: tn('n.rows', plan.addedRows) });
    var done = function () { write(); PMUI.toast(t('insp.filledToast', { what: what }), 'success'); };
    // R33:历史日期(早于当前这一班的日期)上补齐会修改历史记录,先确认
    if (date < Core.nightDate(new Date())) {
      return PMUI.confirm({ title: t('insp.histTitle'), message: t('insp.histMsg', { date: date, what: what }), okText: t('insp.histOk') })
        .then(function (ok) { if (ok) done(); });
    }
    done();
  }

  function openMaintain() {
    var body = h('div');
    function draw() {
      PMUI.clear(body);
      var ins = PMApp.store.get().inspection;
      body.appendChild(h('p', { class: 'muted' }, t('insp.maintainHelp')));
      body.appendChild(h('h3', null, t('insp.points')));
      // 名称框显示界面名称(英文界面下内置的中文默认点位显示英文);没改动时不写回
      var samePoint = function (o, v) { return o.name === v || Core.pointName(o.name) === v; };
      ins.points.forEach(function (p, i) {
        var inp = h('input', { class: 'input', value: Core.pointName(p.name), maxlength: 30, 'aria-label': t('insp.pointAria') });
        inp.addEventListener('change', function () {
          var v = inp.value.trim(); if (!v) { PMUI.toast(t('c.nameEmpty'), 'error'); inp.value = Core.pointName(p.name); return; }
          if (v === Core.pointName(p.name)) return;
          if (PMApp.store.get().inspection.points.some(function (o) { return o.id !== p.id && samePoint(o, v); })) { PMUI.toast(t('insp.pointExists'), 'error'); inp.value = Core.pointName(p.name); return; }
          PMApp.store.update(function (x) { x.inspection.points.forEach(function (o) { if (o.id === p.id) o.name = v; }); });
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm', title: t('c.up') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.points, i, -1); }); draw(); }),
          PMUI.button('↓', { cls: 'btn-sm', title: t('c.down') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.points, i, 1); }); draw(); }),
          PMUI.button(t('c.delete'), { cls: 'btn-sm btn-danger' }, function () {
            if (PMApp.store.get().inspection.points.length <= 1) { PMUI.toast(t('insp.keepPoint'), 'error'); return; }
            PMApp.store.update(function (x) { x.inspection.points = x.inspection.points.filter(function (o) { return o.id !== p.id; }); }); draw();
          })));
      });
      var np = h('input', { class: 'input', placeholder: t('insp.newPoint'), maxlength: 30, 'aria-label': t('insp.newPoint') });
      body.appendChild(h('div', { class: 'edit-row' }, np, PMUI.button(t('insp.addPoint'), { cls: 'btn-primary' }, function () {
        var v = np.value.trim(); if (!v) { PMUI.toast(t('insp.enterPoint'), 'error'); return; }
        if (PMApp.store.get().inspection.points.some(function (p) { return samePoint(p, v); })) { PMUI.toast(t('insp.pointExists'), 'error'); return; }
        PMApp.store.update(function (x) { x.inspection.points.push({ id: Core.genId('p'), name: v }); }); draw();
      })));
      body.appendChild(h('h3', { class: 'section-gap' }, t('insp.slots')));
      ins.slots.forEach(function (s, i) {
        var inp = h('input', { class: 'input', value: s, maxlength: 20, 'aria-label': t('insp.slotAria') });
        inp.addEventListener('change', function () {
          var v = inp.value.trim(); if (!v) { PMUI.toast(t('insp.slotEmpty'), 'error'); inp.value = s; return; }
          if (PMApp.store.get().inspection.slots.some(function (o, j) { return j !== i && o === v; })) { PMUI.toast(t('insp.slotExists'), 'error'); inp.value = s; return; }
          PMApp.store.update(function (x) { x.inspection.slots[i] = v; }); s = v;
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm', title: t('c.up') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.slots, i, -1); }); draw(); }),
          PMUI.button('↓', { cls: 'btn-sm', title: t('c.down') }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.slots, i, 1); }); draw(); }),
          PMUI.button(t('c.delete'), { cls: 'btn-sm btn-danger' }, function () {
            if (PMApp.store.get().inspection.slots.length <= 1) { PMUI.toast(t('insp.keepSlot'), 'error'); return; }
            PMApp.store.update(function (x) { x.inspection.slots.splice(i, 1); }); draw();
          })));
      });
      var ns = h('input', { class: 'input', placeholder: t('insp.newSlotPh'), maxlength: 20, 'aria-label': t('insp.newSlot') });
      body.appendChild(h('div', { class: 'edit-row' }, ns, PMUI.button(t('insp.addSlot'), { cls: 'btn-primary' }, function () {
        var v = ns.value.trim(); if (!v) { PMUI.toast(t('insp.enterSlot'), 'error'); return; }
        if (PMApp.store.get().inspection.slots.indexOf(v) >= 0) { PMUI.toast(t('insp.slotExists'), 'error'); return; }
        PMApp.store.update(function (x) { x.inspection.slots.push(v); }); draw();
      })));
    }
    draw();
    PMUI.modal({ title: t('insp.maintain'), body: body, wide: true, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  // 尚未保存的输入(防抖中),页面隐藏或离开时立即保存
  var pending = [];
  function flushPending() { var list = pending; pending = []; list.forEach(function (f) { f(); }); }
  window.addEventListener('pagehide', flushPending);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushPending(); });
  window.addEventListener('hashchange', flushPending);

  function buildSheet(rec) {
    flushPending();
    var tb = h('tbody'), saved = h('span', { class: 'muted no-print' }, t('insp.autosave'));
    rec.rows.forEach(function (r, i) {
      var mk = function (key, label) {
        var ta = h('textarea', { rows: 1, maxlength: 300, 'aria-label': label });
        ta.value = r[key] || '';
        // 原来只在失焦(change)时保存:填完直接关页面/刷新,最后一格会丢。现在输入停顿 500ms 也保存,
        // 并在页面隐藏时立即保存。保存只写盘,不重绘页面,不影响输入。
        var recDate = date, timer = null;
        var save = function () {
          clearTimeout(timer); timer = null;
          PMApp.store.update(function (d) { var rr = d.inspection.records[recDate]; if (rr && rr.rows[i] && rr.rows[i][key] !== ta.value) { rr.rows[i][key] = ta.value; rr.updatedAt = Date.now(); } });
          saved.textContent = t('insp.savedAt', { time: new Date().toTimeString().slice(0, 8) });
        };
        var flushOne = function () { if (timer) save(); };
        ta.addEventListener('input', function () { grow(ta); if (!timer) pending.push(flushOne); clearTimeout(timer); timer = setTimeout(save, 500); });
        ta.addEventListener('change', save);
        return ta;
      };
      tb.appendChild(h('tr', null, h('td', null, r.slot), h('td', { class: 'left' }, Core.pointName(r.point)), h('td', null, mk('situation', t('insp.col.situation'))), h('td', null, mk('action', t('insp.col.action'))), h('td', null, mk('inspector', t('insp.col.inspector')))));
    });
    var table = h('table', { class: 'tbl insp' }, h('thead', null, h('tr', null, ['slot', 'point', 'situation', 'action', 'inspector'].map(function (k) { return h('th', null, t('insp.col.' + k)); }))), tb);
    setTimeout(function () { Array.prototype.forEach.call(table.querySelectorAll('textarea'), grow); }, 0);
    return h('div', null, h('div', { class: 'table-wrap' }, table), h('p', null, saved));
  }

  root.PMPages.inspection = {
    render: function (view) {
      var d = PMApp.store.get(), ins = d.inspection;
      var q = dateFromHash(); if (q) { date = q; history.replaceState(null, '', '#/inspection'); }
      // 凌晨打开时默认是前一天晚上开始的这次夜班(00:00-05:00 的时间段属于前一天的表)
      if (!date) date = Core.nightDate(new Date());
      var rec = ins.records[date];
      view.appendChild(h('h2', { class: 'page-title' }, t('insp.title')));
      view.appendChild(h('div', { class: 'print-only' }, t('insp.printTitle', { date: date })));
      var di = h('input', { type: 'date', class: 'input', value: date, 'aria-label': t('insp.dateAria') });
      di.addEventListener('change', function () { if (Core.isDateStr(di.value)) { date = di.value; history.replaceState(null, '', '#/inspection'); PMApp.refresh(); } });
      view.appendChild(h('div', { class: 'toolbar' }, di,
        PMUI.button(rec ? t('insp.fill') : t('insp.generate'), { cls: 'btn-primary', title: rec ? t('insp.fillTitle') : '' }, generate),
        h('span', { class: 'spacer' }),
        PMUI.button(t('insp.maintain'), {}, openMaintain),
        PMUI.button(t('c.exportXlsx'), {}, function () {
          if (!rec) { PMUI.toast(t('insp.noSheet'), 'error'); return; }
          PMUI.downloadXlsx([PMExport.inspectionSheet(date, PMApp.store.get().inspection.records[date])], t('insp.file', { date: date })); PMUI.toast(t('c.exported'), 'success');
        }),
        PMUI.button(t('c.print'), {}, function () { if (!rec) { PMUI.toast(t('insp.noSheet'), 'error'); return; } window.print(); }),
        rec ? PMUI.button(t('insp.delDay'), { cls: 'btn-danger' }, function () {
          return PMUI.confirm({ title: t('insp.delTitle'), message: t('insp.delMsg', { date: date }), danger: true, okText: t('c.delete') }).then(function (ok) {
            if (!ok) return; PMApp.store.update(function (x) { delete x.inspection.records[date]; }); PMApp.refresh();
          });
        }) : null));
      if (rec) view.appendChild(PMUI.section(function () { return buildSheet(rec); }));
      else view.appendChild(PMUI.emptyOrProblem(t('insp.empty', { date: date, slots: ins.slots.length, points: ins.points.length })
        + (date !== PMApp.today() && date === Core.nightDate(new Date()) ? t('insp.emptyNight') : ''),
        PMUI.button(t('insp.generateFor', { date: date }), { cls: 'btn-primary' }, generate)));

      // 历史
      var keys = Object.keys(ins.records).sort().reverse();
      var hist = h('div', { class: 'card no-print section-gap' }, h('h3', null, t('insp.history')));
      hist.appendChild(PMUI.section(function () { var box = h('div'); drawHistory(box, keys); return box; }));
      view.appendChild(hist);
    }
  };

  function drawHistory(hist, keys) {
      var ins = PMApp.store.get().inspection;
      if (!keys.length) { hist.appendChild(PMUI.emptyOrProblem(t('insp.noHistory'), PMUI.button(t('insp.generateFor', { date: date }), {}, generate))); return; }
      keys.slice(0, 60).forEach(function (k) {
        var c = Core.inspectionDone(ins.records[k]);
        hist.appendChild(h('div', { class: 'kv' }, h('span', null, k + (k === date ? t('insp.current') : '')), h('span', null, t('c.filled', { done: c.done, total: c.total }) + ' ',
          PMUI.button(t('insp.open'), { cls: 'btn-sm' }, function () { date = k; PMApp.refresh(); window.scrollTo(0, 0); }))));
      });
      if (keys.length > 60) hist.appendChild(h('p', { class: 'muted' }, t('insp.histLimit')));
  }
})(window);
