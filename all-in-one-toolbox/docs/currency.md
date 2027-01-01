# 货币与单位换算

工具箱与首页快捷入口只显示单位换算、字数统计、货币换算；其余原有页面和注册保留，避免破坏旧收藏、引用或其他功能。旧工具不再出现在最近使用入口，文案工坊继续保留。

货币页使用 [Frankfurter v1](https://frankfurter.dev/v1/) 免费参考汇率，以同一份 EUR 基准数据计算交叉汇率。页面显示数据日期和来源；联网成功后缓存该快照，刷新失败时保留并标明缓存及原日期。首次无缓存且无法联网时显示暂无数据，不提供虚构汇率。该接口的 v1 已被官方标记为弃用但仍可用；后续应迁移到 v2。汇率仅供参考，实际交易价格和费用以交易服务商为准。

小程序发布前需要在微信小程序管理后台将 `https://api.frankfurter.dev` 添加到 request 合法域名，并在真机验证。开发者工具关闭域名校验不代表正式版可联网。服务不可用、域名审核未配置或网络失败时，首次使用不能换算；已有缓存可能过期，应查看日期。

单位与货币页面共享布局样式，单位换算继续使用原有双向计算与温度校验。视觉上借鉴常见开源组件库的卡片、选择器和间距做法；未复制 TDesign、Vant Weapp 或 CloudBase 示例的代码或素材。字体和颜色遵循项目现有主题变量。

两个页面已接入中英双语（`locales/zh|en/tools.js`，币种、单位名随语言切换）并跟随浅色/深色/跟随系统三档主题；默认中文时页面文字与旧版一致。英文排版未在真机验证。 / Both pages are bilingual (`locales/zh|en/tools.js`; currency and unit names follow the language) and follow the light/dark/system theme; with Chinese selected the text is unchanged from before. English layout has not been verified on a device.
