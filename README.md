# Poke'Ctool

针对 [Poke'Catch](https://pokecatch-online.app/) 的轻量级开源浏览器脚本。

## 当前功能（v0.1.0）

- **图标直接显示口味数据**：在队伍栏、PC 箱、活动选队、地下/好友借用以及培育屋的宝可梦图标上，直接显示该宝可梦当前的口味增减百分比（无需点开详情）。
  - 绿色标签：正向增益（如 `特攻+20%`）
  - 琥珀黄虚线标签：已开启口味但未喂满（悬停可查看当前合计进度及距满额 20% 还差多少）
  - 红色标签：减益属性（固定 `-20%`，如 `攻击-20%`）
- **实时同步**：兼容 `fmt: 2` 压缩存档与普通存档格式；喂食宝可方块、切换页面或跨标签页更新存档时自动刷新。
- **轻量无侵入**：仅读取本地存档，不修改任何游戏数据；角标设置 `pointer-events: none`，不影响点击与拖拽操作。

## 安装方式

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开 `dist/pokectool.user.js` 并导入/安装到脚本管理器中。
3. 打开 [pokecatch-online.app](https://pokecatch-online.app/) 即可生效。

## 本地开发与构建

本工程零外部依赖，只需 Node.js：

```bash
npm run build   # 从 src/ 合并生成 dist/pokectool.user.js
npm run check   # 构建并执行语法检查
```

## 致谢与协议

本项目采用 [MIT License](./LICENSE)。  
存档格式解析与口味数值公式参考了已停止更新的 `Poke'Catch辅助工具`（GreasyFork `#609205`，MIT 许可证），并进行了精简与模块化重写。
