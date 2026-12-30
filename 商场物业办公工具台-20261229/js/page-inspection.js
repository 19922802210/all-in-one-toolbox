/* 夜间抽查表页:按日期生成、点位/时间段维护、手填、历史、导出、打印 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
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
    if (!plan.addedRows) { PMUI.toast(date + ' 的抽查表已包含当前全部点位和时间段,无需补齐', 'info'); return; }
    var what = '新增 ' + plan.addedPoints.length + ' 个点位(' + plan.addedPoints.slice(0, 5).join('、') + (plan.addedPoints.length > 5 ? ' 等' : '') + '),共 ' + plan.addedRows + ' 行';
    var done = function () { write(); PMUI.toast('已补齐:' + what, 'success'); };
    // R33:历史日期(早于当前这一班的日期)上补齐会修改历史记录,先确认
    if (date < Core.nightDate(new Date())) {
      return PMUI.confirm({ title: '补齐历史抽查表', message: date + ' 是历史日期。补齐会在这一天的记录里' + what + ',原有行和已填内容不变。补上的行是空白的,导出和打印时会出现在这一天的表里。', okText: '补齐' })
        .then(function (ok) { if (ok) done(); });
    }
    done();
  }

  function openMaintain() {
    var body = h('div');
    function draw() {
      PMUI.clear(body);
      var ins = PMApp.store.get().inspection;
      body.appendChild(h('p', { class: 'muted' }, '修改点位/时间段只影响之后生成的表;已保存的历史记录不会变(只有在那一天点"按当前点位补齐"时才会补上新增的行,原有行保留)。'));
      body.appendChild(h('h3', null, '抽查点位'));
      ins.points.forEach(function (p, i) {
        var inp = h('input', { class: 'input', value: p.name, maxlength: 30, 'aria-label': '点位名称' });
        inp.addEventListener('change', function () {
          var v = inp.value.trim(); if (!v) { PMUI.toast('名称不能为空', 'error'); inp.value = p.name; return; }
          if (PMApp.store.get().inspection.points.some(function (o) { return o.id !== p.id && o.name === v; })) { PMUI.toast('点位已存在', 'error'); inp.value = p.name; return; }
          PMApp.store.update(function (x) { x.inspection.points.forEach(function (o) { if (o.id === p.id) o.name = v; }); });
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.points, i, -1); }); draw(); }),
          PMUI.button('↓', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.points, i, 1); }); draw(); }),
          PMUI.button('删除', { cls: 'btn-sm btn-danger' }, function () {
            if (PMApp.store.get().inspection.points.length <= 1) { PMUI.toast('至少保留一个点位', 'error'); return; }
            PMApp.store.update(function (x) { x.inspection.points = x.inspection.points.filter(function (o) { return o.id !== p.id; }); }); draw();
          })));
      });
      var np = h('input', { class: 'input', placeholder: '新点位名称', maxlength: 30, 'aria-label': '新点位名称' });
      body.appendChild(h('div', { class: 'edit-row' }, np, PMUI.button('添加点位', { cls: 'btn-primary' }, function () {
        var v = np.value.trim(); if (!v) { PMUI.toast('请输入点位名称', 'error'); return; }
        if (PMApp.store.get().inspection.points.some(function (p) { return p.name === v; })) { PMUI.toast('点位已存在', 'error'); return; }
        PMApp.store.update(function (x) { x.inspection.points.push({ id: Core.genId('p'), name: v }); }); draw();
      })));
      body.appendChild(h('h3', { class: 'section-gap' }, '时间段'));
      ins.slots.forEach(function (s, i) {
        var inp = h('input', { class: 'input', value: s, maxlength: 20, 'aria-label': '时间段' });
        inp.addEventListener('change', function () {
          var v = inp.value.trim(); if (!v) { PMUI.toast('时间段不能为空', 'error'); inp.value = s; return; }
          if (PMApp.store.get().inspection.slots.some(function (o, j) { return j !== i && o === v; })) { PMUI.toast('时间段已存在', 'error'); inp.value = s; return; }
          PMApp.store.update(function (x) { x.inspection.slots[i] = v; }); s = v;
        });
        body.appendChild(h('div', { class: 'edit-row' }, inp,
          PMUI.button('↑', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.slots, i, -1); }); draw(); }),
          PMUI.button('↓', { cls: 'btn-sm' }, function () { PMApp.store.update(function (x) { PMUI.moveItem(x.inspection.slots, i, 1); }); draw(); }),
          PMUI.button('删除', { cls: 'btn-sm btn-danger' }, function () {
            if (PMApp.store.get().inspection.slots.length <= 1) { PMUI.toast('至少保留一个时间段', 'error'); return; }
            PMApp.store.update(function (x) { x.inspection.slots.splice(i, 1); }); draw();
          })));
      });
      var ns = h('input', { class: 'input', placeholder: '新时间段,如 23:00-24:00', maxlength: 20, 'aria-label': '新时间段' });
      body.appendChild(h('div', { class: 'edit-row' }, ns, PMUI.button('添加时间段', { cls: 'btn-primary' }, function () {
        var v = ns.value.trim(); if (!v) { PMUI.toast('请输入时间段', 'error'); return; }
        if (PMApp.store.get().inspection.slots.indexOf(v) >= 0) { PMUI.toast('时间段已存在', 'error'); return; }
        PMApp.store.update(function (x) { x.inspection.slots.push(v); }); draw();
      })));
    }
    draw();
    PMUI.modal({ title: '维护点位与时间段', body: body, wide: true, noDirtyCheck: true, onClose: function () { PMApp.refresh(); } });
  }

  // 尚未保存的输入(防抖中),页面隐藏或离开时立即保存
  var pending = [];
  function flushPending() { var list = pending; pending = []; list.forEach(function (f) { f(); }); }
  window.addEventListener('pagehide', flushPending);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushPending(); });
  window.addEventListener('hashchange', flushPending);

  function buildSheet(rec) {
    flushPending();
    var tb = h('tbody'), saved = h('span', { class: 'muted no-print' }, '输入后自动保存');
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
          saved.textContent = '已保存 ' + new Date().toTimeString().slice(0, 8);
        };
        var flushOne = function () { if (timer) save(); };
        ta.addEventListener('input', function () { grow(ta); if (!timer) pending.push(flushOne); clearTimeout(timer); timer = setTimeout(save, 500); });
        ta.addEventListener('change', save);
        return ta;
      };
      tb.appendChild(h('tr', null, h('td', null, r.slot), h('td', { class: 'left' }, r.point), h('td', null, mk('situation', '情况')), h('td', null, mk('action', '处理')), h('td', null, mk('inspector', '抽查人'))));
    });
    var table = h('table', { class: 'tbl insp' }, h('thead', null, h('tr', null, ['时间段', '抽查点位', '情况', '处理', '抽查人'].map(function (t) { return h('th', null, t); }))), tb);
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
      view.appendChild(h('h2', { class: 'page-title' }, '夜间抽查表'));
      view.appendChild(h('div', { class: 'print-only' }, date + ' 夜间抽查表'));
      var di = h('input', { type: 'date', class: 'input', value: date, 'aria-label': '抽查日期' });
      di.addEventListener('change', function () { if (Core.isDateStr(di.value)) { date = di.value; history.replaceState(null, '', '#/inspection'); PMApp.refresh(); } });
      view.appendChild(h('div', { class: 'toolbar' }, di,
        PMUI.button(rec ? '按当前点位补齐' : '生成当天抽查表', { cls: 'btn-primary', title: rec ? '把当前点位和时间段里还没有的行补到这一天的表里,已填内容不变;历史日期会先确认' : '' }, generate),
        h('span', { class: 'spacer' }),
        PMUI.button('维护点位与时间段', {}, openMaintain),
        PMUI.button('导出 Excel', {}, function () {
          if (!rec) { PMUI.toast('这一天还没有生成抽查表', 'error'); return; }
          PMUI.downloadXlsx([PMExport.inspectionSheet(date, PMApp.store.get().inspection.records[date])], '夜间抽查表-' + date + '.xlsx'); PMUI.toast('已导出', 'success');
        }),
        PMUI.button('打印', {}, function () { if (!rec) { PMUI.toast('这一天还没有生成抽查表', 'error'); return; } window.print(); }),
        rec ? PMUI.button('删除当天记录', { cls: 'btn-danger' }, function () {
          return PMUI.confirm({ title: '删除抽查记录', message: '删除 ' + date + ' 的抽查记录(含已填写的内容),无法恢复。', danger: true, okText: '删除' }).then(function (ok) {
            if (!ok) return; PMApp.store.update(function (x) { delete x.inspection.records[date]; }); PMApp.refresh();
          });
        }) : null));
      if (rec) view.appendChild(PMUI.section(function () { return buildSheet(rec); }));
      else view.appendChild(PMUI.emptyOrProblem(date + ' 还没有抽查表。将按 ' + ins.slots.length + ' 个时间段 × ' + ins.points.length + ' 个点位预填。'
        + (date !== PMApp.today() && date === Core.nightDate(new Date()) ? '(现在是凌晨,默认显示昨晚开始的夜班;如需其他日期请在上方日期框选择)' : ''),
        PMUI.button('生成 ' + date + ' 的抽查表', { cls: 'btn-primary' }, generate)));

      // 历史
      var keys = Object.keys(ins.records).sort().reverse();
      var hist = h('div', { class: 'card no-print section-gap' }, h('h3', null, '历史记录'));
      hist.appendChild(PMUI.section(function () { var box = h('div'); drawHistory(box, keys); return box; }));
      view.appendChild(hist);
    }
  };

  function drawHistory(hist, keys) {
      var ins = PMApp.store.get().inspection;
      if (!keys.length) { hist.appendChild(PMUI.emptyOrProblem('暂无历史记录。生成过的抽查表会按日期列在这里。', PMUI.button('生成 ' + date + ' 的抽查表', {}, generate))); return; }
      keys.slice(0, 60).forEach(function (k) {
        var c = Core.inspectionDone(ins.records[k]);
        hist.appendChild(h('div', { class: 'kv' }, h('span', null, k + (k === date ? '(当前)' : '')), h('span', null, '已填 ' + c.done + ' / ' + c.total + ' ',
          PMUI.button('打开', { cls: 'btn-sm' }, function () { date = k; PMApp.refresh(); window.scrollTo(0, 0); }))));
      });
      if (keys.length > 60) hist.appendChild(h('p', { class: 'muted' }, '仅显示最近 60 条记录,更早的可用上方日期框查看。'));
  }
})(window);
