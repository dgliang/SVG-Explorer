# SVG Explorer

Lab1 Phase 2 第一部分（VSCode 插件实践）的项目仓库：一个 VSCode 扩展，在资源管理器中为 `.svg` 文件显示 `[]` 标记，并在大纲（Outline）视图中展示 SVG 元素的嵌套结构。

## 运行 A.1 文件标记

1. 准备好 Node.js 24 和 npm，用 VS Code 1.146 或更高的 1.x 版本打开仓库根目录（包含 `package.json` 的文件夹）。
2. 首次运行时，在 VS Code 的集成终端执行 `npm ci` 安装依赖。
3. 打开“运行和调试”，选择 **Run Extension**，按 **F5**。项目会自动编译，并打开一个新的“扩展开发宿主”窗口。
4. 新窗口会自动打开仓库里的 [demo 文件夹](demo/)。查看左侧资源管理器，`example.svg` 旁应显示 `[]`，`notes.txt` 和文件夹 `assets.svg` 旁应没有该标记。展开 `assets.svg`，里面的 `dot.svg` 也应显示 `[]`。无需打开任何 SVG 文件。

如果看不到标记，在开发宿主的设置中搜索 `explorer.decorations.badges`，确认已启用资源管理器徽章。要运行自动化测试，在仓库根目录执行 `npm test`。

任务原文文档见 [phase_cli_2-研-1.md](docs/phase_cli_2-研-1.md)
