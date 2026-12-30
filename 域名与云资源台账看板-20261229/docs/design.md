# 设计

- `js/core.js`:纯逻辑(UMD,Node 可测)。日期 yyyy-mm-dd 本地日历日,用 Date.UTC 做日差,不用 toISOString。
- `js/store.js`:localStorage 封装,可注入 storage;不可用降级内存;数据损坏时备份原文且不覆盖。
- `js/app.js`:界面。三个标签页:域名 / 云资源 / 汇总。
- 记录统一存一个数组,字段 `kind: 'domain'|'cloud'`。
- 年度费用估算规则:仅统计未过期且费用>0 的条目;月付×12,年付×1;按币种分开。域名使用"年费"字段。已知局限:不预测到期后续费价格变化。
- 导出格式:`{app:'domain-cloud-ledger', version:1, exportedAt, items:[...]}`;导入也接受纯数组。
- 状态:加载中/空/错误横幅(存储不可用、数据损坏、导入失败);提交按钮提交期间禁用防重复。
