# DSH-workSpace

DSH (DeepSeek Harness) Web 插件开发工作区 —— 左侧工作树（文件管理器）。

以 IDEA 风格的工作树为目标：在会话列表与聊天之间停靠一个左侧文件树面板（布局方案 A2），
方便浏览和管理当前工作区的文件。

## 布局

- 开关入口：`sidebar.footer.action`（左侧栏底部图标）
- 面板位置：内置侧边栏与聊天列之间，打开时仅推挤中央聊天列
- 数据源：Host `fs` 服务（`listDir` / `stat` / `readText`）+ 会话工作区根目录
- 打开文件：经 `workspaces.openPath` 统一漏斗

## 开发

源码以普通 JavaScript 编写（动态 Cordis 插件形态），本仓库作为源码真源；
会话内通过动态插件机制加载调试，跑通后再考虑打包为独立 bundle。
