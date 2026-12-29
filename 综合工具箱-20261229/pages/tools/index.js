// 工具箱首页：宫格入口 + 搜索
const { createPage } = require('../../utils/page');
const { TOOLS } = require('../../config/tools');
const L = require('./logic');

createPage({
  tabIndex: 3,
  data: { keyword: '', list: TOOLS },

  // 输入时实时过滤
  onSearch(e) {
    const keyword = e.detail.value;
    this.setData({ keyword, list: L.filterTools(keyword) });
  },

  // 清除搜索，恢复全部
  onClear() {
    this.setData({ keyword: '', list: TOOLS });
  },

  // 打开工具子页（$go 自带 200ms 防抖）
  onOpenTool(e) {
    this.$go(e.currentTarget.dataset.path);
  }
});
