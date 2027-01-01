// 内联 SVG 图标
const { iconUri } = require('../../utils/icons');

const COLORS = {
  light: { text: '#20242B', 'text-2': '#59616D', 'text-3': '#7C8694', primary: '#FF7A1A', danger: '#E5484D', success: '#2EA36B', 'on-primary': '#2A1500' },
  dark: { text: '#F6EEE6', 'text-2': '#B7A99A', 'text-3': '#7C6F63', primary: '#FF8A33', danger: '#FF6B70', success: '#4CC38A', 'on-primary': '#2A1500' }
};

Component({
  properties: {
    name: { type: String, value: '' },
    size: { type: Number, value: 40 },
    color: { type: String, value: 'text' },
    theme: { type: String, value: 'light' }
  },
  data: { uri: '' },
  observers: {
    'name, color, theme': function (name, color, theme) {
      const palette = COLORS[theme] || COLORS.light;
      this.setData({ uri: iconUri(name, color.startsWith('#') ? color : palette[color] || palette.text) });
    }
  }
});

