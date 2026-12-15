# Lab1 Phase 2 实验交付文档

## 第一部分 VS Code 扩展实践分析与演示

在同一个开发宿主机中，Explorer 能标记未打开的 SVG，原生 Outline 能随编辑更新并定位源码。

### A.1 文件标记的运行与证据

用 VS Code 打开仓库根目录，准备 Node.js 24 和 npm，在终端运行 `npm ci`。选择 **Run Extension** 并按 **F5**，启动配置会编译扩展，在新的开发宿主中打开 `demo/`。

保持 SVG 关闭，展开 `assets.svg/` 和 `icons/`。两个目录都没有徽标，各自的 `dot.svg` 右侧都显示 `[]`。同层的 `example.svg`、大写后缀的 `logo.SVG`、零字节的 `empty.svg` 和 XML 尚未写完的 `unfinished.svg` 都显示徽标。含 SVG 文本的 `notes.txt` 和 `example.svg.bak` 都没有徽标。

![开发宿主的 Explorer 中，SVG 文件带有方括号，目录、普通文本和备份文件均无标记](../A.1/assets/explorer-rename-before.png)

复现改名时，在演示目录中新建临时文件 `rename.txt`，输入 `<svg/>` 并保存关闭。在 Explorer 中按 **F2**，选中完整文件名，改成 `rename.svg`，再改回 `rename.txt`。实测徽标自动出现再消失。三个状态下读回的文件内容均为 `<svg/>`。

在仓库根目录运行 `npm test -- --grep "SVG Explorer decorations"` 可复验 A.1。

### 宿主和扩展如何协作

1. VS Code 根据清单中的 `onStartupFinished` 激活扩展并调用 `activate(context)`。因此即便用户只浏览文件夹，宿主也能获得装饰提供器。
2. 扩展创建 `SvgFileDecorationProvider` 实例，调用 `window.registerFileDecorationProvider` 注册，并把返回的 `Disposable` 放入 `context.subscriptions`，交由宿主在扩展停用时释放。
3. Explorer 需要显示条目时，由宿主调用 `provideFileDecoration(uri, token)`。提供器先筛选后缀，只对候选 URI 调用 `workspace.fs.stat`。命中普通文件时返回 `FileDecoration('[]')`，目录、已取消请求和查询不到的文件返回 `undefined`。VS Code 负责渲染资源行和徽标。显示过程只查询元数据。
4. 同一个 `activate` 通过 `languages.registerDocumentSymbolProvider` 注册大纲提供器，按 `**/*.[sS][vV][gG]` 匹配文件路径。VS Code 在需要文档符号时调用 `provideDocumentSymbols`。提供器读取 `document.getText()`，因此未保存的编辑也会参与解析。
5. `SvgParser` 使用 `saxes` 的开闭标签事件和栈建立元素树。提供器递归生成 `DocumentSymbol`，用 `range` 表示整个元素，用 `selectionRange` 标出起始标签名。宿主负责显示层级和处理点击跳转。遇到不完整 XML 时，提供器捕获 `SvgParseError` 并返回空数组，后续请求重新解析当前文本。

### 与 Decorator、Adapter 的对应关系

| 模式 | 对照本实现的接口、对象和调用 |
| --- | --- |
| Decorator（装饰器） | 相似处是可以给现有条目附加显示信息。经典 Decorator 实现与被包装组件相同的接口，持有该组件并转发操作。本实现中，提供器实现的是 `FileDecorationProvider`，持有用于查询元数据的文件系统对象。Explorer 仍由宿主绘制，提供器只返回装饰描述。对象组合发生在宿主与已注册提供器之间，调用链中没有包装 Explorer 条目的同接口对象。 |
| Adapter（适配器） | 从输入输出看，提供器把 URI 和文件类型映射成宿主认可的 `FileDecoration`。经典对象适配器还要持有接口不兼容的既有对象，并将目标接口调用翻译为该对象的操作。这里提供器直接实现宿主接口；构造参数 `Pick<vscode.FileSystem, 'stat'>` 只是收窄依赖，默认对象已经提供同签名的 `stat`。测试替身也直接满足该接口，A.1 无须引入独立的 Adapter。 |

两种模式的判断均可从注册位置和提供器持有的对象核对。

### Phase 1 代码复用评估

| Phase 1 能力 | A.1 的取舍及依据 |
| --- | --- |
| SVG 解析 | 标记取决于扩展名和文件类型。引入解析会额外读取内容，并可能让空文件、未闭合 XML 丢失标记。这两个样例都已通过验收。 |
| 图形模型 | 一个徽标对应一个文件 URI；同一文件中矩形、文字、分组的数量和属性都不会改变结果，因而无需构造图形对象。 |
| 树遍历 | 目录展开和逐条请求由 Explorer 负责。每次回调只处理给定 URI，无须遍历 SVG 元素树或递归扫描目录。 |

#### A.2 的复用取舍

合并版本使用独立的解析器和元素模型。当前扩展仓库未包含 Phase 1 源码，以下按大纲需要的数据评估复用条件。

| 能力 | 复用条件与实际选择 |
| --- | --- |
| 解析 | 点击定位需要保留当前文本中的元素范围和标签名范围。复用旧解析器需要它提供这两组位置，并能处理未保存的文本。当前实现用 `saxes` 记录 UTF-16 偏移量，测试覆盖多行属性、CRLF 和 Unicode。 |
| 模型 | 大纲要保留原始名称、可缺省的 id、子节点顺序及源码范围，还要显示 `defs`、`path`、`use` 等元素。`SvgElement` 直接表达这些数据，避免把文档限定到 Phase 1 的图形集合。 |
| 遍历 | 可以沿用有序深度优先遍历的思路。大纲需要把每个子符号挂到父符号的 `children`，因此 `toDocumentSymbol` 递归转换元素树。复用已有遍历器的前提是它能保留父子关系、顺序和源码位置。 |

上述选择可从解析、树结构和符号范围用例核对。

### AI 建议的检查与修正

| 开发中的建议 | 实际检查与决定 |
| --- | --- |
| 以 `onStartupFinished` 激活，使未打开的 SVG 也可获得标记 | 首次调试中入口断点未命中。修正调试脚本对编译产物路径的匹配后重新运行，断点命中 `activate`；宿主日志记录了该激活事件，打开的 SVG 文档数为 0。保留原激活配置。 |
| 忽略后缀大小写，并在后缀命中后查询文件类型 | 题目只明确要求 `.svg`。用 `logo.SVG` 文件和 `assets.svg/` 目录核对两条规则：前者出现徽标，后者无徽标。随后用 `example.svg.bak` 验证只有最后的后缀参与匹配。 |
| 改名后若徽标滞后，可考虑发送装饰变更事件 | 在真实 Explorer 中用 F2 往返改名，两次均自动刷新。当前实现沿用宿主已有刷新行为。 |
| 用合并后的示例检查点击定位和未保存编辑 | 逐行核对 `nested.svg` 后选用第 9 行的 `rect#start`。首次自动编辑多留了一个 `>`，大纲按非法 XML 清空。调整验收脚本，清空编辑区后再输入完整 XML，复测确认节点名称与层级随编辑更新。 |

断点、自动化用例和改名截图分别保存在各阶段的验收记录中。

### A.2 大纲与 A.1 文件标记的联合验收

在开发宿主打开演示目录副本，先检查 Explorer 中的徽标。以文本方式打开 [nested.svg](../demo/nested.svg)，展开左下角的 Outline。点击 `svg → g#diagram → g#groupA → rect#start` 后，光标定位到第 9 行第 14 列的 `rect` 标签名。同组无 id 的元素显示为 `circle`，左侧文件列表中的徽标仍可见。

![Explorer 中的 SVG 文件标记、Outline 选中的 rect#start 与第 9 行源码](assets/outline.png)

| 在同一窗口中编辑 [unfinished.svg](../demo/unfinished.svg) | 观察结果 | 截图 |
| --- | --- | --- |
| 打开尚未写完的 `<svg><g` | 大纲清空，文件标记仍在 | [不完整输入](assets/incomplete.png) |
| 补全分组、圆形和闭合标签，保留未保存状态 | 恢复为 `svg → g#recovered → circle` | [恢复后](assets/recovered.png) |
| 将内容替换为 `<svg><g id="updated"><text/></g></svg>` | 更新为 `svg → g#updated → text`，磁盘文件仍是原始内容 | [再次编辑](assets/updated.png) |

#### 自动化复验

运行 `npm test`。本次使用本机安装的 VS Code 1.150.0 作为隔离测试宿主，编译和 ESLint 通过，39 项测试通过，其中有 1 项脚手架示例。其余 38 项包括 [12 项文件装饰测试](../src/test/svgFileDecorationProvider.test.ts)、[13 项解析测试](../src/test/svgParser.test.ts)、[7 项大纲提供器测试](../src/test/svgDocumentSymbolProvider.test.ts)和 [6 项集成测试](../src/test/svgOutline.integration.test.ts)。集成测试通过 `vscode.executeDocumentSymbolProvider` 调用实际注册的提供器，覆盖嵌套、扩展名匹配、未保存编辑、错误输入和修复后恢复。

当前解析器主动拒绝含 `DOCTYPE` 的文档，这类文件的大纲会为空。可用仓库里的 `nested.svg` 复现上述定位效果。
