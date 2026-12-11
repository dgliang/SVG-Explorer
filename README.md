# SVG Explorer

Lab1 Phase 2 第一部分（VSCode 插件实践）的项目仓库：一个 VSCode 扩展，在资源管理器中为 `.svg` 文件显示 `[]` 标记，并在大纲（Outline）视图中展示 SVG 元素的嵌套结构。

## 运行 A.1 文件标记

1. 准备好 Node.js 24 和 npm，用 VS Code 1.146 或更高的 1.x 版本打开仓库根目录（包含 `package.json` 的文件夹）。
2. 首次运行时，在 VS Code 的集成终端执行 `npm ci` 安装依赖。
3. 打开“运行和调试”，选择 **Run Extension**，按 **F5**。项目会自动编译，并打开一个新的“扩展开发宿主”窗口。
4. 新窗口会自动打开仓库里的 [demo 文件夹](demo/)。查看左侧资源管理器，展开 `icons` 和 `assets.svg` 两个目录，对照下表。无需打开任何 SVG 文件。

| 演示条目 | 预期标记 | 检查点 |
| --- | --- | --- |
| `example.svg`、`logo.SVG` | `[]` | 小写和大写扩展名都能识别 |
| `empty.svg`、`unfinished.svg` | `[]` | 前者为零字节文件，后者是尚未写完的 XML |
| `notes.txt`、`example.svg.bak` | 无 | 两个文件都含 SVG 内容，实际扩展名分别为 `.txt` 和 `.bak` |
| `icons/`、`assets.svg/` | 无 | 即使目录名以 `.svg` 结尾，目录本身也无标记 |
| `icons/dot.svg`、`assets.svg/dot.svg` | `[]` | 两个目录中的 SVG 子文件均有标记 |

要演示删除，可以在 `demo` 里临时新建 `gone.svg`，看到 `[]` 后删除它，再确认 `example.svg` 的标记仍然可见。要验证删除后的查询和连续两次请求对原文件的影响，运行下方的自动化测试；测试会在临时目录中比对文件名和原始字节。

如果看不到标记，在开发宿主的设置中搜索 `explorer.decorations.badges`，确认已启用资源管理器徽章。要运行自动化测试，在仓库根目录执行 `npm test`。

第一部分的实现分析和验收截图见 [A.3 交付文档](docs/A.3/README.md)。实验要求见 [任务书](docs/phase_cli_2-研-1.md)。
