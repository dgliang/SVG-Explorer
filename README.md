# SVG Explorer

SVG Explorer 是 Lab1 Phase 2 第一部分的 VS Code 扩展。它在资源管理器中为 `.svg` 文件显示 `[]` 标记，并在原生大纲（Outline）中展示元素层级，支持点击节点定位源码。

按任务书第 7 节要求，第一部分 A.3 的设计分析、演示截图和测试结果集中在 [实验交付文档](doc/README.md)。本页介绍如何启动扩展和复现两项功能。

## 启动扩展

1. 准备好 Node.js 24 和 npm，用 VS Code 1.146 或更高的 1.x 版本打开仓库根目录（包含 `package.json` 的文件夹）。
2. 首次运行或依赖更新后，在仓库根目录的集成终端执行 `npm ci` 安装依赖。
3. 打开“运行和调试”，选择 **Run Extension**，按 **F5**。项目会自动编译，并打开一个新的“扩展开发宿主”窗口。
4. 在新窗口自动打开的 [demo 文件夹](demo/) 中依次检查下面两项功能。扩展会在宿主启动后自动激活。

## A.1 文件标记

保持 SVG 关闭，在左侧资源管理器展开 `icons` 和 `assets.svg` 两个目录。

| 演示条目 | 预期标记 | 检查点 |
| --- | --- | --- |
| `example.svg`、`nested.svg`、`logo.SVG` | `[]` | 小写和大写扩展名都能识别 |
| `empty.svg`、`unfinished.svg` | `[]` | 前者为零字节文件，后者是尚未写完的 XML |
| `notes.txt`、`example.svg.bak` | 无 | 两个文件都含 SVG 内容，实际扩展名分别为 `.txt` 和 `.bak` |
| `icons/`、`assets.svg/` | 无 | 即使目录名以 `.svg` 结尾，目录本身也无标记 |
| `icons/dot.svg`、`assets.svg/dot.svg` | `[]` | 两个目录中的 SVG 子文件均有标记 |

要演示删除，可以在 `demo` 里临时新建 `gone.svg`，看到 `[]` 后删除它，再确认 `example.svg` 的标记仍然可见。要验证删除后的查询和连续两次请求对原文件的影响，运行下方的自动化测试；测试会在临时目录中比对文件名和原始字节。

如果看不到标记，在开发宿主的设置中搜索 `explorer.decorations.badges`，确认已启用资源管理器徽章。

## A.2 大纲与源码定位

1. 在开发宿主中打开 [nested.svg](demo/nested.svg)。如果看到图片预览，右键编辑器标签页，选择“重新打开编辑器的方式”中的“文本编辑器”。
2. 展开资源管理器下方的“大纲”（Outline）。如果视图隐藏，可从资源管理器右上角的“…”菜单启用。依次展开 `svg → g#diagram → g#groupA`，点击 `rect#start`，光标应跳到第 9 行的 `rect`。同组的 `circle` 没有 id，只显示标签名。
3. 将第 9 行的 `id="start"` 改为 `id="end"`，稍等即可看到大纲更新为 `rect#end`。按 **Ctrl+Z** 还原。
4. 打开 [unfinished.svg](demo/unfinished.svg)，此时大纲为空。全选并替换为 `<svg><g id="recovered"><circle/></g></svg>`，无需保存即可看到 `svg → g#recovered → circle`。演示后撤销修改。

## 自动化测试

在仓库根目录执行 `npm test`，依次运行 TypeScript 编译、ESLint 和 VS Code 宿主测试。首次运行测试可能需要下载测试用的 VS Code。
