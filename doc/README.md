# SVG Explorer：VS Code 扩展实践报告

本报告说明 SVG Explorer 的功能行为、实现结构、宿主协作机制、设计模式对应关系与 Phase 1 代码复用评估，并给出可复现的测试与验收方式。对应[实验任务书](phase_cli_2-研-1.md)第一部分 A.1–A.3。

扩展的两项能力建立在同一组约束之上：

- **界面由宿主负责，扩展只提供数据。** 徽标由 Explorer 渲染，大纲由原生 Outline 渲染，扩展返回 `FileDecoration` 与 `DocumentSymbol`，不直接绘制界面。
- **判定与文件内容解耦。** 文件标记只依据 URI 与条目元数据；是否合法、是否可解析都不参与判断。
- **解析层不依赖宿主 API。** `SvgParser` 接受字符串并返回元素树，可脱离 VS Code 单独测试；与宿主相关的转换集中在提供器内。

## 1. 环境与启动

1. 安装 Node.js 24 与 npm，使用 VS Code 1.146 及以上版本。
2. 在仓库根目录执行 `npm ci` 安装锁定依赖。
3. 选择“运行和调试”中的 **Run Extension** 并按下 F5。`.vscode/launch.json` 的 `preLaunchTask` 会启动 `npm run watch`，把 TypeScript 编译到 `out/`，随后打开扩展开发宿主，工作区为 `demo/`。

宿主启动后扩展随 `onStartupFinished` 自动激活。若徽标不可见，检查设置 `explorer.decorations.badges`；若大纲视图隐藏，在资源管理器右上角的 `···` 菜单中启用“大纲”。`demo/.vscode/settings.json` 已将 `*.svg` 关联为文本编辑器，其他工作区若遇到图片预览，可通过“重新打开编辑器的方式 → 文本编辑器”切换。

## 2. A.1 SVG 文件标记

### 2.1 判定规则

`SvgFileDecorationProvider.provideFileDecoration(uri, token)` 按以下顺序处理每个请求：

1. 请求已取消，或 `uri.path` 的后缀（忽略大小写）不是 `.svg`，直接返回 `undefined`，不发起 I/O。
2. 对候选条目调用 `workspace.fs.stat(uri)` 获取类型。
3. 查询结束后再次检查取消状态，并要求 `type` 含 `FileType.File` 位。
4. 满足条件时返回 `new vscode.FileDecoration('[]')`；其余情况返回 `undefined`。
5. 查询期间条目消失会抛出 `FileSystemError`，提供器吞掉该异常并返回 `undefined`；其他异常继续向上抛出，避免掩盖编程错误。

| 条目 | Explorer 显示 | 判定依据 |
| --- | --- | --- |
| `example.svg`、`logo.SVG` | `[]` | 后缀匹配忽略大小写 |
| `empty.svg`、`unfinished.svg` | `[]` | 只查询元数据，不解析 XML |
| `notes.txt`、`example.svg.bak` | 无标记 | 仅末尾扩展名参与判断 |
| `assets.svg/`、`icons/` 等目录 | 无标记 | `FileType.File` 位不成立 |
| 目录内的 `dot.svg` | `[]` | 子文件独立判定，徽标不传播到父目录 |

![Explorer 中 SVG 文件显示方括号标记，目录与非 SVG 文件没有标记](A.1/assets/explorer-badge.png)

### 2.2 行为契约

- **只读。** 提供器只读取条目类型，不读取、写入、重命名文件；界面标记与文件系统中的名称、内容相互独立。测试对同一组条目连续发起两次装饰请求，比较目录项名称与文件原始字节，确认无副作用。
- **无状态。** 徽标固定为字面量 `[]`，不使用颜色或主题变量，也不反映文件是否打开、是否合法。
- **可取消。** 请求前后均检查 `CancellationToken`，早期返回避免无效查询。
- **可替换依赖。** 构造函数参数为 `Pick<vscode.FileSystem, 'stat'>`，默认使用 `vscode.workspace.fs`，测试可注入只实现 `stat` 的替身。

## 3. A.2 SVG 大纲

### 3.1 从文本到元素树

`SvgParser.parse(source)` 使用 `saxes@6.0.0`（开启 `xmlns` 与 `position`）以事件方式建树：

1. `opentagstart` 时以 `parser.position` 反查 `<` 的位置，得到开始标签偏移，并校验其后紧跟的标签名与事件一致，无法确定位置时抛出 `SvgParseError`。
2. `opentag` 时要求栈为空处的根元素为 `<svg>`，命名空间为空或 `http://www.w3.org/2000/svg`；随后创建节点、写入 id 与标签名范围、挂到栈顶父节点并压栈。
3. `closetag` 时弹栈并写入结束偏移；自闭合元素同样经历入栈与出栈。
4. 解析结束时要求恰好一个根元素且栈为空，否则视为文档不完整。

`saxes` 的语法错误与 `DOCTYPE` 声明统一转换为 `SvgParseError`。注释与 CDATA 不产生元素节点；`defs`、`path`、`polygon`、`use` 等不属于 Phase 1 图形模型的元素照常保留。偏移量均为 UTF-16 下标，区间左闭右开，记录元素整体与起始标签名两组范围。

### 3.2 从元素树到文档符号

`SvgDocumentSymbolProvider.provideDocumentSymbols(document, token)` 的映射规则：

| 元素属性 | `DocumentSymbol` 字段 | 规则 |
| --- | --- | --- |
| 标签名与 id | `name` | 有非空 id 时为 `标签名#id`，否则为标签名 |
| 元素整体范围 | `range` | 通过 `document.positionAt` 转换首尾偏移 |
| 起始标签名范围 | `selectionRange` | 点击后定位到标签名，而不是元素首字符 |
| 子节点数量 | `kind` | 有子节点为 `SymbolKind.Object`，叶子为 `SymbolKind.Field` |
| `children` | `DocumentSymbol.children` | 递归转换，保持文档顺序 |

文本来自 `document.getText()`，即编辑器缓冲区而非磁盘，因此未保存的修改会立即反映到大纲。注册使用 `**/*.[sS][vV][gG]` 匹配文件名，大小写扩展名均可获得符号。

### 3.3 不完整输入与恢复

编辑过程中 XML 可能暂时不合法，此时提供器捕获 `SvgParseError` 并返回空数组，大纲清空但扩展保持激活；下一次请求重新解析当前全文，文本恢复合法后符号自动重建。非解析类异常不被吞掉，继续向上抛出。

| 编辑器内容（未保存） | 大纲 | 文件标记 |
| --- | --- | --- |
| `<svg><g` | 空 | 保留 `[]` |
| `<svg><g id="recovered"><circle/></g></svg>` | `svg → g#recovered → circle` | 保留 `[]` |
| `<svg><g id="updated"><text/></g></svg>` | `svg → g#updated → text` | 保留 `[]` |

![不完整 XML 时大纲为空，文件标记仍然存在](A.3/assets/incomplete.png)
![补全后大纲恢复](A.3/assets/recovered.png)
![再次编辑后大纲更新](A.3/assets/updated.png)

每次请求都重新解析全文，避免复用失效偏移量，代价是大文档在高频编辑时的解析开销为 O(n)。当前解析器仅接受单一 `<svg>` 根，拒绝 `DOCTYPE` 声明，不展开自定义 DTD 实体。

## 4. 宿主与扩展的职责划分

`package.json` 声明 `activationEvents: ["onStartupFinished"]` 与入口 `./out/extension.js`。VS Code 启动完成后调用 `activate(context)`，入口创建两个提供器并注册，把返回的 `Disposable` 放入 `context.subscriptions`，扩展停用时由宿主统一释放。两项功能共享同一生命周期，但各自通过独立接口接受请求。

| 调用环节 | A.1 文件装饰 | A.2 文档符号 |
| --- | --- | --- |
| 注册 | `window.registerFileDecorationProvider` | `languages.registerDocumentSymbolProvider` |
| 宿主回调 | `provideFileDecoration(uri, token)` | `provideDocumentSymbols(document, token)` |
| 扩展输入 | URI 与取消令牌 | 当前文本文档与取消令牌 |
| 扩展输出 | `FileDecoration` 或 `undefined` | 有序的 `DocumentSymbol[]` |
| 宿主渲染 | 将徽标叠加到文件行 | 渲染符号树，处理点击、折叠与光标跟随 |

该结构体现控制反转：扩展在激活时完成注册，之后由宿主决定何时、以何种参数发起调用；扩展不轮询文件系统，也不维护界面状态。文件重命名后宿主以新 URI 请求装饰，内容编辑后宿主以同一 URI 的新版本文本请求符号，两条更新通道互不依赖。

## 5. 与经典设计模式的对应关系

### 5.1 文件装饰与 Decorator 模式

经典 Decorator 的结构是：装饰器与被包装组件实现同一接口，持有组件引用，在转发调用的同时附加行为；组合发生在构造期，调用链对客户端透明。

`SvgFileDecorationProvider` 实现宿主定义的 `FileDecorationProvider`，但系统中不存在它包装的另一个提供器实例，它也不转发任何调用。被装饰的对象是宿主文件树中的一行条目，该条目由 VS Code 创建和渲染，扩展无法访问；装饰数据在宿主渲染时被组合进条目，组合点位于 Explorer 的渲染管线，而非扩展内部。

| 维度 | 经典 Decorator | A.1 文件装饰 |
| --- | --- | --- |
| 被增强对象 | 组件实例 | 宿主维护的文件树条目 |
| 接口关系 | 装饰器与组件实现同一接口 | 扩展实现提供器接口，不代理其他提供器 |
| 持有与转发 | 持有组件并转发调用 | 不持有条目，不转发绘制调用 |
| 组合位置 | 装饰器内部，构造期 | 宿主渲染管线，运行期 |
| 状态归属 | 装饰器实例字段 | 宿主 UI；扩展无状态 |
| 可见数据 | 完整对象 | 仅 URI、元数据与返回的装饰对象 |

结论：两者目标一致，都是在不改变主体的前提下附加信息；但结构不同，A.1 没有接口一致性与委托转发，组合由宿主完成。可以借鉴“主体与附加信息分离”的思路，但不应把它称为经典 Decorator 的实现实例；宿主把该机制命名为 decoration，与 GoF 的 Decorator 同名不同构。

### 5.2 文件装饰与大纲提供器中的 Adapter 模式

对象适配器实现调用方要求的目标接口，持有接口不兼容的既有对象，并把请求与结果转换为双方可理解的形式。

A.1 中，`provideFileDecoration` 把“URI 加条目类型”的判定结果映射为 `FileDecoration`，属于数据形态转换。构造参数 `Pick<vscode.FileSystem, 'stat'>` 的作用是收窄依赖以便替换测试替身，而传入的 `workspace.fs` 本身已能直接响应 `stat(uri)`，不存在需要转换的异构接口。因此 A.1 是数据映射，不构成经典对象适配器。

A.2 中，`SvgDocumentSymbolProvider` 符合对象适配器的全部角色：

| 角色 | 对应实现 |
| --- | --- |
| Target（调用方要求的接口） | `vscode.DocumentSymbolProvider` |
| Adaptee（既有实现） | `SvgParser` 与只读的 `SvgElement` 树 |
| Adapter | `SvgDocumentSymbolProvider` |
| Client | VS Code 语言服务 |

适配动作包括：`TextDocument` 转字符串；UTF-16 偏移转 `Position` 与 `Range`；`SvgElement` 树转 `DocumentSymbol` 树；名称规则由 `标签名` 扩展为 `标签名#id`。适配器通过构造注入持有解析器（对象适配器，而非类继承），因此解析器不引用 `vscode` 模块，可独立测试，宿主 API 的变化也被限制在适配器内部。

## 6. Phase 1 代码复用评估

评估对象为 Phase 1 的 `final` 版本 CLI（[仓库](https://github.com/Toria-kiri/advanced-software-development-lab1/tree/final)），模块路径属于该 CLI 仓库。结论按模块给出：

| Phase 1 模块 | 在 CLI 中的职责 | 复用结论 | 理由 |
| --- | --- | --- | --- |
| `src/io/SvgParser.ts` | 基于 `@xmldom/xmldom` 建立 DOM，校验图形与属性，为缺失 id 的元素自动编号 | 复用设计思路，不搬用代码 | 本扩展需要源码位置与原始 id。自动编号会让无 id 元素显示源码中不存在的标识，因此改为事件解析并记录原始 id 与偏移 |
| `src/model/SvgNode.ts`、`Group.ts`、`Document.ts` | 表达父子关系，维护图形索引与文档约束 | 复用模型思想 | 沿用有序 `children` 与只读视图；旧节点缺少定位所需的元素范围与标签名范围，由 `SvgElement` 补充 |
| `src/model/ShapeFactory.ts`、`Shape.ts` | 创建六类可编辑图形，支持移动、缩放与序列化 | 不复用 | 大纲需要保留 `defs`、`path`、`polygon`、`use` 等模型外元素；直接转换通用元素树既可保留这些节点，又无需构造可编辑对象 |
| `src/commands/TreeCommand.ts` | 深度优先遍历分组，输出带描述与位置信息的 CLI 树 | 复用遍历结构 | 沿用深度优先递归与兄弟顺序；CLI 的位置是结构路径，点击定位需要文本行列，改由 `toDocumentSymbol` 生成 |
| `src/io/SvgFileStore.ts`、`SvgSerializer.ts` | 读写磁盘上的 SVG 文档 | 不复用 | 大纲必须读取编辑器缓冲区；未保存时磁盘仍是旧版本，读盘会导致名称与位置滞后 |

综上，可复用的是结构与原则：有序树、只读模型、深度优先遍历、解析与表示分离。未直接引入任何 CLI 生产模块，原因是两类程序面对的需求不同——CLI 需要可编辑、可序列化且经校验的图形模型，扩展需要保留原始结构、原始 id 与源码位置的无损视图。用例覆盖了无 id 元素、模型外标签、多行属性、CRLF 与 Unicode 偏移，验证上述差异已被处理。

## 7. 测试与验收

### 7.1 执行方式

在仓库根目录执行 `npm test`。`pretest` 先运行 `npm run compile` 与 `npm run lint`；随后 `@vscode/test-cli` 按 `.vscode-test.mjs` 的配置启动隔离的扩展宿主，加载 `out/test/**/*.test.js`。首次运行可能需要下载测试宿主。

### 7.2 用例分布

| 套件 | 用例数 | 验证重点 |
| --- | ---: | --- |
| [文件装饰](../src/test/svgFileDecorationProvider.test.ts) | 12 | 后缀匹配（含大小写）、目录排除、取消、条目消失、父目录不传播、重复请求只读性 |
| [SVG 解析](../src/test/svgParser.test.ts) | 13 | 嵌套与兄弟顺序、原始 id、模型外元素、注释与 CDATA、多行属性、偏移量、CRLF 与 Unicode、命名空间、非法输入 |
| [大纲提供器](../src/test/svgDocumentSymbolProvider.test.ts) | 7 | 命名规则、层级、定位范围、取消、解析失败与恢复、异常透传 |
| [宿主集成](../src/test/svgOutline.integration.test.ts) | 6 | 真实激活、文件匹配、宿主命令返回的符号、未保存更新、非法 XML 恢复 |
| [脚手架示例](../src/test/extension.test.ts) | 1 | 与 SVG 功能无关的示例断言 |

### 7.3 验收对照

| 验收要求 | 验证方式 | 证据 |
| --- | --- | --- |
| SVG 文件显示 `[]`，非 SVG 文件与目录无标记 | 单元测试覆盖后缀、类型与目录；集成测试通过宿主命令确认 | 2.1 节截图、文件装饰套件 |
| 标记不改变文件名与内容 | 连续两次装饰请求后比较目录项名称与文件字节 | 文件装饰套件 |
| 大纲展示嵌套层级，有 id 时为 `标签名#id`，无 id 时显示标签名 | 解析与符号转换的单元测试 | 3.2 节规则、大纲套件 |
| 点击节点定位到对应源码 | 集成测试校验 `selectionRange` 指向标签名 | [大纲定位截图](A.3/assets/outline.png) |
| 编辑后大纲随未保存内容更新 | 集成测试直接修改缓冲区并再次请求符号 | 3.3 节表格、更新截图 |
| XML 不完整时大纲为空且扩展不崩溃，补全后恢复 | 单元测试断言空数组，集成测试断言修复后符号恢复、扩展仍激活 | 3.3 节截图 |
| 宿主与扩展的注册、回调关系 | 对照 `extension.ts` 的注册代码与调用表 | 第 4 节 |

单元测试与集成测试的分工是：单元测试直接调用提供器与解析器，断言返回值与偏移量；集成测试通过 `vscode.executeDocumentSymbolProvider` 等方法走真实宿主链路，断言激活状态、文件匹配与未保存更新。界面效果另外通过扩展开发宿主中的截图确认。

## 8. AI 建议的核验与修正

| 初始建议或判断 | 核验方式 | 结论与处理 |
| --- | --- | --- |
| 仅凭入口断点确认 `onStartupFinished` | 宿主能启动但断点未命中，核对调试配置与编译产物路径 | 断点须映射到 `out/extension.js`；改为以宿主日志与断点双重确认激活事件 |
| 文件重命名后需要主动监听并刷新徽标 | 在 Explorer 中往返重命名，观察徽标变化 | 宿主会以新 URI 重新请求装饰，无需额外监听 |
| 用 `saxes` 构建带位置的元素树 | `strict` 模式下编译在第三方声明文件中报 `TS2344` | 保留 `strict`，开启 `skipLibCheck`，再以完整编译与测试复核 |
| 集成测试统一断言非法 XML 返回 `[]` | 直接调用提供器返回空数组，宿主命令返回 `undefined` | 单元测试断言空数组；集成测试接受两种空结果，并验证修复后的符号恢复 |

## 9. 约束与已知限制

- 解析器要求单一 `<svg>` 根元素并校验命名空间，拒绝 `DOCTYPE` 声明，不展开自定义 DTD 实体。
- 每次大纲请求都重新解析全文，大文档高频编辑时存在 O(n) 的重复开销，未做增量缓存。
- 文件标记为静态文本 `[]`，不区分文件状态，不使用颜色或主题 token。
- 功能依赖原生 Outline、`explorer.decorations.badges` 设置与文本编辑器关联；以图片方式打开 SVG 时不提供符号。
- 提供器面向文件系统 URI，未覆盖未命名缓冲区等无路径文档。

## 10. 材料索引

- [任务书](phase_cli_2-研-1.md)
- [A.1 开发规划](A.1/开发规划.md)
- [A.2 设计与 Phase 1 对比](A.2/A2部分文档.docx)
- [A.1 文件标记截图](A.1/assets/explorer-badge.png)
- 截图：[大纲定位](A.3/assets/outline.png)、[不完整输入](A.3/assets/incomplete.png)、[恢复](A.3/assets/recovered.png)、[再次编辑](A.3/assets/updated.png)
- [源码](../src/)、[测试](../src/test/)、[示例工作区](../demo/)
