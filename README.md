# SVG Explorer

一个使用 TypeScript 编写的 VS Code 扩展，实现 Lab1 Phase 2 第一部分（VSCode 插件实践）的两项能力：在资源管理器中标记 SVG 文件，在原生大纲视图中展示 SVG 元素层级并支持点击定位。

扩展只向宿主提供显示数据，不重命名文件、不修改文件内容；界面之外的任何状态都保持不变。

| 任务 | 实现 |
| --- | --- |
| A.1 SVG 文件标记 | 资源管理器（Explorer）在 `.svg` 文件行尾显示 `[]` 徽标，后缀匹配忽略大小写；目录、非 SVG 文件与备份文件不显示徽标。 |
| A.2 SVG 大纲 | 原生大纲（Outline）按嵌套层级列出元素，节点名为 `标签名#id`，缺少 id 时仅显示标签名；点击节点定位到源码，编辑未保存时大纲随缓冲区内容更新。 |
| A.3 分析与提交 | [实验报告](doc/README.md) 收录职责划分、设计模式对照、Phase 1 复用评估、测试与验收记录。 |

## 环境要求

- Node.js 24 与 npm
- VS Code 1.146 及以上（`package.json` 中 `engines.vscode` 为 `^1.146.0`）

## 安装与启动

```bash
npm ci
```

用 VS Code 打开仓库根目录，在“运行和调试”中选择 **Run Extension** 并按下 F5。启动前执行默认构建任务（`npm run watch`），把 `src/` 编译到 `out/`；扩展开发宿主以 [demo/](demo/) 为工作区打开。

## 示例工作区

[demo/](demo/) 覆盖标记与大纲的判定边界，可直接用于验收：

| 路径 | 用途 |
| --- | --- |
| `example.svg`、`nested.svg` | 正常 SVG；`nested.svg` 含多层分组，用于大纲定位 |
| `logo.SVG` | 大写后缀，验证后缀匹配忽略大小写 |
| `empty.svg`、`unfinished.svg` | 空文件与未完成文件，验证标记不依赖解析结果 |
| `notes.txt`、`example.svg.bak` | 非 SVG 条目，验证不会误标记 |
| `assets.svg/`、`icons/` | 名为 `assets.svg` 的目录及其子文件，验证目录排除与徽标不向父目录传播 |
| `.vscode/settings.json` | 将 `*.svg` 关联到文本编辑器，避免默认以图片预览方式打开 |

## 使用

**文件标记。** 扩展在 VS Code 启动完成后（`onStartupFinished`）自动激活，无须打开文件即可在 Explorer 中看到徽标。若徽标不可见，确认设置 `explorer.decorations.badges` 处于开启状态。

**大纲定位。** 以文本方式打开 `demo/nested.svg`，展开资源管理器下方的“大纲”，层级为 `svg → g#diagram → g#groupA`。选择 `rect#start` 会定位到第 9 行的标签名；把 `id="start"` 改为 `id="end"` 后，未保存状态下大纲即更新为 `rect#end`。若 SVG 被当作图片打开，右键编辑器标签页，选择“重新打开编辑器的方式 → 文本编辑器”。

## 代码结构

| 文件 | 职责 |
| --- | --- |
| [src/extension.ts](src/extension.ts) | 激活入口：注册两个提供器与示例命令，注册句柄统一加入 `context.subscriptions` 由宿主释放 |
| [src/svgFileDecorationProvider.ts](src/svgFileDecorationProvider.ts) | 文件装饰提供器：按 URI 后缀与条目类型判定，返回 `FileDecoration` 或 `undefined` |
| [src/svgParser.ts](src/svgParser.ts) | 基于 `saxes` 的事件式 SVG 解析器，输出带源码偏移的元素树，不依赖 VS Code API |
| [src/svgElement.ts](src/svgElement.ts) | 只读元素模型：标签名、可选 id、元素与标签名的 UTF-16 偏移量、子节点 |
| [src/svgDocumentSymbolProvider.ts](src/svgDocumentSymbolProvider.ts) | 大纲提供器：把元素树转换为 `DocumentSymbol` 层级与定位范围 |

## 测试

```bash
npm test
```

`pretest` 先执行 `npm run compile` 与 `npm run lint`，随后由 `@vscode/test-cli` 在扩展宿主中运行 `out/test/**/*.test.js`。测试套件共 39 项用例：文件装饰 12 项、SVG 解析 13 项、大纲提供器 7 项、宿主集成 6 项，另有 1 项脚手架示例。用例分布与验收对照见[实验报告](doc/README.md#7-测试与验收)。

## 文档

- [实验报告：A.1–A.3](doc/README.md)
- [实验任务书](doc/phase_cli_2-研-1.md)
- [A.1 开发规划](doc/A.1/开发规划.md)
- [A.2 设计与 Phase 1 对比](doc/A.2/A2部分文档.docx)
