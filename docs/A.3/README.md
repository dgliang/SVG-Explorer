# 第一部分 A.3 · VS Code 扩展实践

## A.1 文件标记的运行与证据

在 Windows、VS Code 1.150.0 上验收了提交 `e839aae` 的扩展代码。用 VS Code 打开仓库根目录，准备 Node.js 24 和 npm，在终端运行 `npm ci`。选择 **Run Extension** 并按 **F5**，启动配置会编译扩展，在新的开发宿主中打开 `demo/`。[扩展清单](../../package.json) · [调试配置](../../.vscode/launch.json) · [完整运行说明](../../README.md)

保持 SVG 关闭，展开 `assets.svg/` 和 `icons/`。两个目录都没有徽标，各自的 `dot.svg` 右侧都显示 `[]`。同层的 `example.svg`、大写后缀的 `logo.SVG`、零字节的 `empty.svg` 和 XML 尚未写完的 `unfinished.svg` 都显示徽标。含 SVG 文本的 `notes.txt` 和 `example.svg.bak` 都没有徽标。[共用示例 SVG](../../demo/example.svg) · [全部演示样例](../../demo/)

![开发宿主的 Explorer 中，SVG 文件带有方括号，目录、普通文本和备份文件均无标记](../A.1/assets/explorer-rename-before.png)

复现改名时，在演示目录中新建临时文件 `rename.txt`，输入 `<svg/>` 并保存关闭。在 Explorer 中按 **F2**，选中完整文件名，改成 `rename.svg`，再改回 `rename.txt`。实测徽标自动出现再消失。三个状态下读回的文件内容均为 `<svg/>`。[改为 SVG 后](../A.1/assets/explorer-rename-svg.png) · [改回文本后](../A.1/assets/explorer-rename-after.png)

在仓库根目录运行 `npm test -- --grep "SVG Explorer decorations"` 可复验 A.1。2026-12-11 的宿主验收中，编译、ESLint 和 12 项提供器测试均通过。测试覆盖了请求取消、文件消失后继续处理下一个文件，以及连续两次请求后逐次比对目录项和文件字节。[测试源码](../../src/test/svgFileDecorationProvider.test.ts) · [分阶段验收记录](../A.1/开发规划.md)

## 宿主和扩展如何协作

1. VS Code 根据清单中的 `onStartupFinished` 激活扩展并调用 `activate(context)`。因此即便用户只浏览文件夹，宿主也能获得装饰提供器。[扩展清单](../../package.json)
2. 扩展创建 `SvgFileDecorationProvider` 实例，调用 `window.registerFileDecorationProvider` 注册，并把返回的 `Disposable` 放入 `context.subscriptions`，交由宿主在扩展停用时释放。[激活入口](../../src/extension.ts)
3. Explorer 需要显示条目时，由宿主调用 `provideFileDecoration(uri, token)`。提供器先筛选后缀，只对候选 URI 调用 `workspace.fs.stat`。命中普通文件时返回 `FileDecoration('[]')`，目录、已取消请求和查询不到的文件返回 `undefined`。VS Code 负责渲染资源行和徽标。显示过程只查询元数据。[装饰提供器](../../src/svgFileDecorationProvider.ts)

## 与 Decorator、Adapter 的对应关系

| 模式 | 对照本实现的接口、对象和调用 |
| --- | --- |
| Decorator（装饰器） | 相似处是可以给现有条目附加显示信息。经典 Decorator 实现与被包装组件相同的接口，持有该组件并转发操作。本实现中，提供器实现的是 `FileDecorationProvider`，持有用于查询元数据的文件系统对象。Explorer 仍由宿主绘制，提供器只返回装饰描述。对象组合发生在宿主与已注册提供器之间，调用链中没有包装 Explorer 条目的同接口对象。 |
| Adapter（适配器） | 从输入输出看，提供器把 URI 和文件类型映射成宿主认可的 `FileDecoration`。经典对象适配器还要持有接口不兼容的既有对象，并将目标接口调用翻译为该对象的操作。这里提供器直接实现宿主接口；构造参数 `Pick<vscode.FileSystem, 'stat'>` 只是收窄依赖，默认对象已经提供同签名的 `stat`。测试替身也直接满足该接口，A.1 无须引入独立的 Adapter。 |

两种模式的判断均可从注册位置和提供器持有的对象核对。[注册源码](../../src/extension.ts) · [提供器源码](../../src/svgFileDecorationProvider.ts)

## Phase 1 代码复用评估

| Phase 1 能力 | A.1 的取舍及依据 |
| --- | --- |
| SVG 解析 | 标记取决于扩展名和文件类型。引入解析会额外读取内容，并可能让空文件、未闭合 XML 丢失标记。这两个样例都已通过验收。 |
| 图形模型 | 一个徽标对应一个文件 URI；同一文件中矩形、文字、分组的数量和属性都不会改变结果，因而无需构造图形对象。 |
| 树遍历 | 目录展开和逐条请求由 Explorer 负责。每次回调只处理给定 URI，无须遍历 SVG 元素树或递归扫描目录。 |

A.1 的生产代码对上述三类模块均无依赖。A.2 评估复用时，还需核对 Phase 1 代码能否保留元素层级及源文本位置，后者直接影响点击大纲节点后能否定位。[A.1 实现](../../src/svgFileDecorationProvider.ts) · [嵌套示例](../../demo/example.svg)

## AI 建议的检查与修正

| 开发中的建议 | 实际检查与决定 |
| --- | --- |
| 以 `onStartupFinished` 激活，使未打开的 SVG 也可获得标记 | 首次调试中入口断点未命中。修正调试脚本对编译产物路径的匹配后重新运行，断点命中 `activate`；宿主日志记录了该激活事件，打开的 SVG 文档数为 0。保留原激活配置。 |
| 忽略后缀大小写，并在后缀命中后查询文件类型 | 题目只明确要求 `.svg`。用 `logo.SVG` 文件和 `assets.svg/` 目录核对两条规则：前者出现徽标，后者无徽标。随后用 `example.svg.bak` 验证只有最后的后缀参与匹配。 |
| 改名后若徽标滞后，可考虑发送装饰变更事件 | 在真实 Explorer 中用 F2 往返改名，两次均自动刷新。当前实现沿用宿主已有刷新行为。 |

断点、自动化用例和改名截图分别保存在各阶段的验收记录中。[A.1 开发与验收记录](../A.1/开发规划.md)

## A.2 合并后的共同验收

当前验收版本尚未包含 A.2 大纲提供器。合并后由 A.2 负责人补入实现与测试入口、注册和回调说明，以及 Phase 1 解析、模型和遍历的实际复用结论。两位负责人使用同一开发宿主共同复验：

1. 先观察关闭文档时的文件徽标，再以文本编辑器打开 [example.svg](../../demo/example.svg)。在原生 Outline 中展开根节点和 `g#card`，点击无 id 的 `rect`，保存同时显示大纲选中项和第 3 行源码定位的真实截图。
2. 在示例副本的 `g#card` 内再嵌入一层 `g`，核对新增分组和无 id 叶子的层级是否随编辑更新。再用 [unfinished.svg](../../demo/unfinished.svg) 核验不完整 XML 的处理。将实际结果和异常输入证据补入本节，并核对两项功能在同一宿主中同时生效。
