# Glassmorphism Plus Changelog

本文件只记录 **Glassmorphism Plus** 自己的发行版本。原始 Glassmorphism 的版本历史请查看[上游仓库](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism/releases)；Plus 的选择性同步记录见 [UPSTREAM.md](UPSTREAM.md)。

## [3.1.3] - 2027-01-01（正式发布）

### 调整

- 首页延迟趋势的不可达区间每列显示五个等距圆点，深色模式用蜜橙色，浅色模式用琥珀黄色。不可达点阵与无采样斜纹的上下边缘对齐。
- 部分丢包的红色线段与相邻蓝线保持相同粗细。

### 修复

- 固定不可达时段时，选框完整包住整段底色和圆点。

[完整变更记录](https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v3.1.2...v3.1.3)

[3.1.3]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.3

## [3.1.2] - 2026-12-19（正式发布）

### 调整

- 移除首页延迟趋势每条曲线下方的摘要行和占位，部分丢包用红色线段表示。
- 不可达区间采用细点阵。仅在固定点阵后，所选线路的标题显示连续不可达时长。无采样保留斜纹。
- 统一延迟趋势和事件表的丢包率文字分级。10.0% 属于黄色，10.1% 起为橙色，70.0% 起为红色。

### 修复

- 保留有效时段内的蓝色渐变，包括紧邻缺口的半格和两个缺口之间的单格。
- 修正事件表切换全窗、概览柱和具体时段时，丢包率文字颜色与当前读数不一致的问题。
- 修复窄卡片固定时段后，延迟趋势顶部丢包率图例末尾显示不全的问题。

[完整变更记录](https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v3.1.1...v3.1.2)

[3.1.2]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.2

## [3.1.1] - 2026-12-15（正式发布）

### 新增

- 后台「05 · 节点卡片、列表与快捷控制」新增「延迟趋势展示时长」和「事件表展示时长」。两项独立生效，访客仍通过首页工具栏切换模式。
- 页脚新增「更新内容」。在当前页面即可阅读随主题安装的本版 GitHub Release 正文，打开时无需访问 GitHub。

### 调整

- 延迟趋势可回看 1、2、3、4、6 小时，默认 3 小时。各档分别按 2、2、3、4、5 分钟汇总，保留平滑曲线、峰谷和缺口。
- 延迟趋势用暖橙色柔光标出部分丢包，红色方括号标出不可达区间，斜纹表示已确认的无采样。丢包率配色与事件表一致。固定时，蓝框覆盖连续不可达区间，仍可逐格查看读数。
- 事件表可回看 1、4、6、8、10 小时，默认 6 小时。各档固定 20 根概览柱，每柱分别覆盖 3、12、18、24、30 分钟。异常明细按 3 分钟保留，点击记录可联动查看同节点的其他线路。
- 悬停事件表概览柱时由卡片直接显示时段和读数，移除遮挡图表的多行日期提示。传统模式保留 1 小时、每格 3 分钟的双排色块。

### 修复

- 修复首次打开延迟趋势时，窗口起始处已确认的无采样区间可能未显示斜纹的问题。历史记录不足时不推断为无采样。
- 修复事件表选中概览柱后异常记录未同步高亮的问题。悬停或固定柱子时，当前页内对应的多条记录可同时高亮。指向单条记录仍精确定位到 3 分钟。
- 改进历史数据精度切换时的取数逻辑，减少遗漏仍可用的分钟记录。实际回看范围取决于后端的保留时间、返回精度和采样情况。

### 版本状态

- v3.1.1 成为 3.1 系列首个正式推荐版本。v3.1.0 的 GitHub Release 调整为预发布，原标签、安装包和维护记录保留。

[完整变更记录](https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v3.1.0...v3.1.1)

[3.1.1]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.1

## [3.1.0] - 2026-12-13（正式发布）

### 首页延迟趋势曲线优化

维护日期：2026-12-14（北京时间）

- 首页延迟趋势采用平滑曲线连接相邻有效时段，减少频繁波动时的尖角，保留原有峰谷高度和出现时间。
- 缺少有效延迟的时段继续断开显示。采样频率、延迟及丢包统计、异常标记和时段定位保持不变。
- 已安装 v3.1.0 的用户可重新下载同名安装包并安装，获取本次显示优化。

### 维护更新 · 2026-12-13（北京时间）

- 桌面端访客网络栏改为固定宽度，完整显示最长 IPv4 地址。切换短地址或三位数纯净度评分时布局保持稳定。超长 IPv6 地址在末尾省略，可在访客详情中查看完整地址。
- 移动端布局和网络查询行为保持不变。此前已安装 v3.1.0 的用户可重新下载同版本安装包并安装，获取本次显示修复。

### 新增

- 首页 Ping 支持传统、延迟趋势、事件表三种模式。管理员在第 05 组设置「首页延迟与丢包展示模式」，访客可在首页切换，选择仅在当前标签页内保留。
- 延迟趋势用 30 个两分钟时段展示近一小时，事件表用 20 个三分钟时段展示同一窗口；异常记录按时间倒序排列，每页三条，支持时段定位。
- 首页 Ping 预览及节点详情图表支持手动刷新，保留任务选择、时间范围和图表设置。
- 首页工具栏新增独立的访客网络入口，支持 IPv4、IPv6 并行查询、归属资料和 ipnet.coffee 纯净度评分。

### 优化

- 改进低延迟曲线，每条线路保留最近两次丢包或不可达摘要，支持固定时段与多线路联动。
- 每条任务独立提示等待采样，用颜色和图形区分部分丢包、不可达与无采样；简化任务摘要，完整统计仍可在详情查看。
- 延迟和丢包率图标随读数宽度自适应，兼顾四档卡片密度。极窄屏幕上，等待采样标签在空间不足时切换为时钟图标。

### 修复

- 新增展示模式在等待采样时保留已确认的异常记录，补齐无采样标记与两列读数，区分无采样与不可达。
- 避免中文状态文字被挤压、短读数前留白过大，以及长 IPv6 地址与其他访客资料重叠。

[完整变更记录：v3.0.3...v3.1.0](https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v3.0.3...v3.1.0)

[3.1.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.0

## [3.0.3] - 2026-12-12（正式发布）

- 首页 Ping 任务摘要复用轨道的蓝色波形和紫色柱状图，保留读屏标签、原有数值和信息入口。
- 在任务名称的省略边界内预留起始空间，避免首字母贴边裁切。
- 维护流程按改动范围选择验证，共用构建结果；纯文档和发布收尾不再重复产品回归。

[3.0.3]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.0.3

## [3.0.2] - 2026-11-16（正式发布）

- 首页 Ping 弹窗和节点详情页按当前节点的任务 ID 显示名称与选择；保留合法的数字名称，不会把已删除的同名任务历史拼给新任务。
- 超过 1 天的历史图只为缺少样本的当前任务补入近期实测点；1 天及更短窗口使用自己的查询结果。保留真实时间、断点与最新延迟，不用摘要造线，不把全丢包画为 0 ms。
- 访客信息面板随包提供原有固定图标，连续打开详情页时不再为这组图标访问外部图标服务。其他图标和定位服务沿用原有方式。

[3.0.2]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.0.2

## [3.0.1] - 2026-11-15（正式发布）

- 仅替换任务历史轨道左侧的指标标识为蓝色波形和紫色柱状图，保留任务摘要、信息入口与两轨各 20 格。
- mini／compact／comfortable／large 的可视格高分别由 3／4／5／5px 调整为 4／5／6／6px；不扩张任务面板。
- 整理配色中心的方案、浅深色组、五个颜色项目和输入区。保留访客只读与管理员编辑、草稿预览／取消、全量设置合并和保存读回；不改变 Ping 绑定。
- 保留点阵地球、VPS 国旗、三网监控、历史图表及 Service Worker。正式包在 Windows 官方 Komari 1.6.0 上通过新装和同版本升级；Linux 官方 1.4.3、1.5.0、1.5.0-fix1、1.5.1、1.6.0 矩阵通过，其验证包的 772 个解压文件与正式包一致。浏览器仿真不代表所有实体设备。

## [3.0.0] - 2026-10-26（首次预发布，后转正式）

- 维持 v2.8.4 视觉基础，恢复原有四个方案各自的卡片材质、深浅文字、阴影、hover、语义色和标准图表系列色；保留原布局、四档密度与三任务六排历史。
- 在延迟监测中心和后台管理之间加入常驻配色入口；访客可只读查看公开站点配色，不触发管理员请求。管理员验证后通过五个色点按钮切换卡片、控制区、主文字、次文字与边框，使用字节精确的色盘、RGB／HEX／透明度、浅深编辑组及严格十键 JSON。
- 配色中心统一编辑全站默认，移除个人覆盖、范围切换与调整项目下拉框。打开时验证权限并读取最新设置，草稿独立；底部仅保留取消／保存，取消显示当前站点配色而非旧快照。
- 全站保存保留真实权限检查、完整设置 fresh merge、共享有界串行队列、冲突及读回检查；点击保存直接执行，不再弹出重复确认，保存期间禁止重复提交。成功核验后的提示 5 秒自动关闭，仍可手动关闭；失败与待确认提示不自动关闭。
- 高级操作将“导入到草稿”精简为“导入”，仍只原子更新草稿预览；保留复制十键颜色，移除手动重新读取按钮，开窗加载与必要的自动读取／读回不变。旧个人配色记录不读、不写、不删除，不再覆盖全站配色。
- 原方案与真正的自定义十色继续保留；旧后台 softFrost 标识只读回退，启动不写服务器。保留后台配色字段、Ping 绑定、未知设置、北京时间三段模式、监控请求／统计与字节不变的兼容 Worker。
- 固定 Komari 1.6.0 的影响分析与实装验证详见[兼容记录](docs/compatibility/komari-1.6.0.md)。实体 iPhone Safari 未作为本轮自动化验证结果。

## [2.8.4] - 2026-09-25（正式发布）

- 修复 iPhone／移动端窄屏下，首页 Ping 完整弹窗与节点详情页关闭“丢包数据”后单图时间刻度重叠的问题：基础时间轴启用与双图一致的标签避让，不改变字体、时间轴类型、采样数据或查询范围。桌面端作为正常非回归基线。
- 增加实际 ECharts 模型与 Canvas 标签位置回归，覆盖 360／375／390／393／430px 窄屏、连续切换、滚动返回、视窗变化、长时间窗、选择／图例、旋转、空数据、零值与真实丢包语义；Chromium 与 WebKit 通过。
- 完成固定 Komari 1.5.1 官方二进制的 Linux／Windows 同包隔离安装／升级验证，并保留 fix1、1.5.0、1.4.3 对照；具体范围见[兼容记录](docs/compatibility/komari-1.5.1.md)。未移植官方前端或改动后台。
- 保留 Header Tooltip、Ping 圆点标签、页脚、配置与同地址 `/sw.js` 在线兼容策略；不修改依赖或发布其他版本。

## [2.8.3] - 2026-09-21（正式发布）

- 首页 Ping 趋势行改用蓝色／紫色圆点配合“延迟／丢包”文字，去除标签描边与底色；圆点与任务标题状态点共用 6px 尺寸，保持四种卡片尺寸、固定 20 格与既有数据及交互逻辑。
- 页脚版本提示仅显示版本号与维护者，不再附加 Git 提交短哈希；保留项目链接、Komari 版本提示和构建追溯机制。
- 主题简介更新为 `Enhanced Komari Glassmorphism based on sanrokamlan’s original.`；保持 `glassmorphism-plus` 身份与全部配置项。官方后台按钮直接使用当前主题标识，本轮不修改其大小写。
- 沿用兼容 `/sw.js` 和在线访问策略，不恢复手动恢复页或官方离线外壳；安装包原样附带既有 LICENSE。新简介的[市场跟进资料](docs/theme-market-submission.md)供维护者更新既有条目。
- 同版本修复：恢复顶部工具按钮的美化提示，深色模式使用浅底深字及同色箭头，移除重复的原生 title；保留三种直接主题模式、按钮行为、无障碍名称和其他数据提示。

## [2.8.2] - 2026-09-20（正式发布）

- 新增稳定 `/sw.js` 无 fetch 兼容层，使已安装的旧根 Worker 可经原 URL 更新；不创建新的全站注册、不代理请求、不自动导航其他标签页。
- 同版本精简：移除独立手动恢复页面、专用脚本与首页提示；兼容 `/sw.js` 字节及安装／激活逻辑不变，旧注册仍通过浏览器标准生命周期自然更新，无需额外页面。
- 默认保留存储；官方主题往返实测证明固定 revision 会复用旧 Plus 外壳，因此仅删除精确 cache／revision／已核对 HTML SHA 匹配的单个旧首页条目，不删除 api-cache 或任何用户资料。
- 根作用域前台及后台不再使用原 Worker 的离线外壳和运行时缓存。在线升级、后台与资料保护测试详见[兼容说明](docs/compatibility/service-worker.md)；用户反馈当前使用正常，原 iPhone Safari 各模式仍未完整实测，不保证所有黑屏原因相同。

以下为最初 v2.8.2 后端适配验证记录，后续启动兼容改动以上述内容为准：

- 验证同一主题安装包在 Komari 1.4.3、1.5.0 与 1.5.0-fix1 官方发行二进制上的安装、公开节点、Metric／Legacy 历史、HTTP／WebSocket 和管理员配置往返。
- 增加 GPU 状态可选字段、真实零值和 Ping Metric 时间／丢包语义契约测试。1.5.0 的 GPU 最新值修正来自后端，Plus 沿用原有有效字段，不新增 GPU 面板或请求。
- 记录同 origin 官方 PWA 缓存与 1.5.0 → fix1 升级限制；Plus 不注销 Worker、不清空浏览器数据、不宣称修复所有 PWA 场景。
- 最初适配轮产品源码、样式、Ping／Tooltip、缓存、调度、依赖和内置 admin-app 保持 v2.8.1 不变；本轮新增限定的启动兼容层，仍不改动这些业务模块。

## [2.8.1] - 2026-09-12

- 优化浅色主题首页节点卡片内部信息块与 Ping 容器，使用现有可自定义的控制面板填色，弱化硬边框；保持原尺寸、深色面板与 Ping 趋势条不变。
- 首页节点卡片新增公开备注标签，与在线时长、价格保持同款样式；仅展示公开备注纯文字，空值隐藏、长文本单行截断，不读取或回退到私有备注。
- 修复移动端共享 Tooltip 滚动时可能被兼容 mouseleave 提前关闭的问题，保留轻点关闭与桌面鼠标交互。
- 本版本为 Pre-release，待用户实际测试确认后再转为正式版本；保持既有 Ping 数据读取、缓存与调度行为。

## [2.8.0] - 2026-09-09

- 节点详情页与首页完整 Ping 弹窗默认开启丢包历史图，共用任务、时间范围、底部图例、时间参考线与单个 Tooltip；关闭“丢包数据”恢复单延迟图，首页小型时间桶与列表展示不变。
- 保留同节点的范围选择与显式全不选，区分同名任务；换节点恢复默认开启并隔离迟到响应。
- 按同节点、同任务与精确时间戳保留已有 Metric 丢包比例，展示 0% 至 100% 及真实空缺；旧接口缺少逐点丢包时保持未知，不由延迟或统计摘要推断。
- 丢包曲线不平滑、不补点，延迟平滑仍只影响展示；现有查询参数、Metric/Legacy fallback、缓存、调度和历史覆盖逻辑不变。
- 优化延迟／丢包共享 Tooltip 宽度，根据任务名称和数值自然排版，减少多余空白。
- 为探测不可达和非零丢包数值增加红色文字提示，极小正丢包显示为 `<0.1%`，缺失值保持未知。
- 手机端支持轻点 Tooltip 内容关闭，同时保留长列表上下滑动与滚动浏览。
- 撤销移动端 Tooltip 时间线避让与图外资料区，恢复此前悬浮提示行为；保留首页完整 Ping 弹窗双图、紧凑宽度、异常红字及手机轻点／滚动操作。

## [2.7.4] - 2026-09-07

### Fixed

- 节点详情页使用明确的响应式布局：手机端标题、节点切换器和服务商信息分行；PC 端服务商归入节点身份区，切换器独立右对齐。长名称可收缩省略，不挤压在线状态或超出详情内容边界。
- 同一节点的 Ping 任务选择独立于时间范围，包含自定义范围；UUID 改变时重新初始化，任务列表更新时清理已不存在的选项。

### Release policy

- 新建 GitHub Release 默认 Pre-release，标题等于 tag，不自动标记 Latest；用户实测后自行提升，只有明确的单次授权可例外。
- 保持 Ping RPC、查询参数、Metric／Legacy、缓存、调度、bucket、统计和节点业务逻辑不变；继续执行风险相关回归、敏感资料与安装包校验。

## [2.7.3] - 2026-09-06

### Changed

- 当前维护者、正式仓库和有效发布链接统一为 VoyagerProbe；页脚仅保留由 manifest 构建版本提供的 `v<version> · VoyagerProbe`，仓库上游归属与 LICENSE 保持。
- 永久验证与报告流程按变更风险执行必要门禁，复用一致依赖和构建产物，不重复执行无关矩阵。

### Fixed

- PingChart 任务统计 Tooltip 使用配套、不透明的 popover 背景与前景色；深浅主题及打开时切换主题均保持可读，数值与单位不换行，窄屏使用局部布局。
- 列表 Ping 单元格复用既有停用快照保留机制，避免旧列表离场时回退为空灰格；节点、任务与可见权限身份变化会使保留失效，原有订阅仍立即停止。

### Compatibility and performance

- 未修改 Ping RPC、请求参数、Metric／Legacy、共享缓存、调度器、任务配置、bucket 或图表统计公式；未新增依赖、请求或 timer，继续兼容 Komari `1.4.3`。

## [2.7.2] - 2026-09-04

### Fixed

- 首页节点卡片的每个有效 Ping 任务现在始终渲染同一共享窗口内的 20 个三分钟 bucket；最新槽由既有窗口结构直接提供，正常与异常任务同步显示，不再因 `PENDING` 透明规则看似缺少最右一格。
- 将既有 `PENDING` 与 `CONFIRMED_MISSING` 分别映射为独立的 `WAITING_SAMPLE`／“等待采样”和 `NO_SAMPLE`／“无采样”展示语义；旧空槽仍须在时间推进、既有写入宽限结束且成功查询覆盖后才收敛，late backfill 可原位恢复真实数据。
- `WAITING_SAMPLE` 精确复用 v2.6.0 中性灰色 token；`NO_SAMPLE` 迁移复用 v2.7.1 原延迟不可达的红色对角斜纹、透明度与内描边；真实 `latency=null + loss=100%` 的 `UNREACHABLE` 两条轨道统一复用现有 `--ping-outage` 实心红色。
- 当前等待 bucket 恢复既有 Tooltip 触发路径和 ARIA 文案；“等待采样”“无采样”“探测不可达”“更新失败”“任务失效”保持互不混用，空值不显示或统计为 `100%` 丢包。

### Compatibility and performance

- Ping RPC、请求参数、Metric／Legacy、缓存键、共享 scheduler、timer、任务绑定、长范围图表、首页卡片尺寸与双轨几何均未修改；未增加生产依赖或请求。
- 继续兼容 Komari `1.4.3`。

## [2.7.1] - 2026-09-04

### Fixed

- 首页节点卡片将成功查询后仍为空的已结束 Ping bucket 明确收敛为“无采样”：延迟与丢包保持空值、不计入平均，并使用红色低透明斜纹内描边，与真实 `100%` 丢包的不可达实心红状态区分。
- 当前采集桶始终保持等待；刚关闭的桶沿用既有写入宽限与有限重试预算，连续离线桶可各自收敛，迟到真实样本仍可把“无采样”恢复为数据或不可达。
- 移除首页 Header 工具按钮重复的黑色自定义 Tooltip，只保留浏览器原生 `title`，并保留 `aria-label` 与键盘焦点能力。
- Header 主题快捷入口改为“浅色模式／北京时间自动／深色模式”三个直接选择按钮；访客显式偏好沿用既有本地键并优先于后台默认，“北京时间自动”复用现有 UTC+8 07:00–18:59 明亮、19:00–06:59 暗色的中央时钟逻辑。

### Compatibility and performance

- Ping RPC、请求参数、Metric／Legacy、批处理、去重、缓存键、调度器、并发、任务目录、长范围图表、绑定与三分钟 20 bucket 几何均未修改；未增加生产依赖、请求或 timer。
- 继续兼容 Komari `1.4.3`。

## [2.7.0] - 2026-09-04

### Fixed

- 节点详情页与首页 Ping 弹窗共用同一显示时间域：相对范围的右边界收紧到当前已选中且可见任务中的最新最终真实样本，不再显示所有曲线结束后的共同空白尾部。
- 保留请求窗口原始左边界、7／14／30 天多层历史、自定义固定范围和内部真实缺口；不复制末值、不插值、不添加合成终点，继续使用 `connectNulls: false`。

### Changed

- 浅色主题首页 NodeCard 外沿改为由既有玻璃边框与文字 token 混合出的轻量边界；三块信息面板与 Ping 任务条使用同一语义来源的内描边，在图片、模糊和遮罩背景下更易分辨。
- 深色主题卡片边框、背景、阴影与 Ping 颜色保持不变，四种 NodeCard 尺寸及单任务／三网布局继续保持原有几何。

### Compatibility and performance

- Ping RPC、请求参数、Metric／Legacy 选择、归一化、缓存键、刷新调度、长范围 coverage、三分钟 bucket、Tooltip 与任务绑定均未修改；展示域重算不新增请求、timer 或生产依赖。
- 继续兼容 Komari `1.4.3`。

## [2.6.0] - 2026-09-04

### Changed

- 将公开 Ping 页面文案统一为“延迟监测中心”“延迟任务概览”和“延迟任务配置”。
- 延迟任务概览卡片移除冗余的延迟／丢包摘要，只保留任务名称、ID、类型、间隔、覆盖数量与覆盖节点。
- 覆盖节点改为带标题的自动换行胶囊标签列表；长列表使用有界滚动，避免撑坏任务卡片并保留全部节点信息。

### Compatibility

- 本版仅调整延迟任务概览页面与对应入口文案；首页节点卡片、三网监控、延迟／丢包 bucket、Tooltip、任务绑定、API／RPC 与指标读取逻辑保持不变。
- 继续兼容 Komari `1.4.3`，未增加生产依赖。

## [2.5.0] - 2026-09-03

### Hotfix

- 修正干净生产构建遗漏 Komari 1.4.x `/api` 基址、导致公开首页错误请求 `/rpc2` 并进入全局 RPC 错误状态的问题。
- 区分 JSON-RPC application error、真实网络故障与主题初始化故障；Retry 在基础网络恢复后可直接重新载入节点。
- 增加公开启动、可选 Ping／汇率失败隔离、HTTP 200 RPC error、网络恢复与构建资产引用完整性回归；版本继续为 `2.5.0`。

### Changed

- 首页 NodeCard Ping 统一为同一小时窗口内对齐的 20 个三分钟半开区间；Tooltip 同时展示固定 bucket 区间和最新真实样本时刻，不再把两者混为一个时间。
- OPEN / PENDING 采集槽保留固定几何，但在有真实结果或确认的不可达、缺失、错误前不可见、不可交互且不显示等待 Tooltip。
- 价值与费用明细在 iPhone 与其他小屏上改为 safe-area 内的近全屏内部滚动布局，使用固定标题、响应式摘要、标准 Switch 与移动卡片投影；桌面表格保持原样。

### Compatibility and performance

- 保留既有 task/node identity、Metric/Legacy fallback、有限重试、grace/deadline、heartbeat、cleanup、late backfill、计费算法与 API/schema 契约。
- 12 节点 × 3 任务仍只使用共享窗口与有界请求；Chromium 完整回归 188/188、WebKit desktop + iPhone 376/376 通过。

## [2.3.1] - 2026-09-03

### Changed

- 为同一真实样本中 `latency = null` 且 `loss = 100%` 的明确不可达状态加入独立强错误红色；严重高延迟或部分丢包继续使用 critical degradation 色，不再与完全不可达同色。
- 移除 NodeCard Ping 任务条原生 `title`，任务摘要统一由信息图标触发即时 portal Tooltip，并支持 hover、focus、点击／触摸、Esc、外部点击与 viewport 碰撞处理。
- 时间桶改用同一自定义 Tooltip 系统，标签／数值 grid 可完整容纳三位数延迟、100% 丢包、不可达、缺失、等待与更新失败状态。
- task header 使用稳定 grid，为任务名、延迟、丢包和信息图标保留独立空间；四种卡片尺寸的单任务／三网模式继续保持双轨各 20 格固定几何。

### Compatibility and release

- 既有 task identity、Metric／Legacy 查询、归一化、缓存、fallback、timer、scheduler 与 subscriber 均未改写；Tooltip 交互不新增 RPC。
- 正式 Release 默认上传本地已验证客户安装 ZIP 作为唯一自定义 asset；ZIP 继续留在 Git 之外，上传后须回下载并复核 SHA-256、根结构与 manifest。

## [2.3.0] - 2026-09-03

### Changed

- 修正 NodeCard Ping 延迟严重度误判：`158–180ms` 不再直接显示为严重红色；延迟按 `60 / 100 / 160 / 200ms` 分级，`>200ms` 才进入严重档，丢包继续独立判级。
- 强化延迟／丢包双 20 格的固定标签栏，在 mini、compact、comfortable、large、单任务／三任务及深浅模式下保持固定 bucket 几何与更清晰的信息层级。
- 每个 bucket 的 hover／focus Tooltip 统一展示同一任务、同一时间点的延迟与丢包；等待、暂无采样、更新失败和不可达使用互不混淆的文案。
- 真实 `latency = null` 且同点 `loss = 100%` 的观测明确显示为不可达：延迟轨和丢包轨均使用错误红，摘要保持 `延迟 -`／`丢包 100%`；单独的 null、补点空值与失败请求不会冒充不可达。

### Compatibility and performance

- 本版仅调整 NodeCard Ping 展示判定、样式与回归测试；既有 task identity、Metric／Legacy 归一化、分桶、缓存、fallback、共享 scheduler、timer 与 subscriber 均未改写。
- 新增阈值边界、正常／部分丢包／不可达／等待／确认缺失／请求失败、Tooltip 成对语义，以及四种尺寸 × 单／三任务 × 桌面／平板／移动端 × 深浅模式的固定几何回归。

### Credits

- 延迟分级和色彩语义参考了 Komari-Theme-LuminaPlus v1.3.1 的公开行为；实现仍为 Glassmorphism Plus 架构内的 clean-room reimplementation，详见 [CREDITS.md](CREDITS.md)。

## [2.2.0] - 2026-09-02

### Changed

- 首页 NodeCard Ping 延迟与丢包轨道统一为固定 20 格；mini、compact、comfortable、large 使用明确的固定高度、bucket gap 与行间距，数值、hover、focus 和 tooltip 不再改变几何。
- 100% 丢包统一显示为 `延迟 -` 与唯一的 `丢包 100%`；延迟轨标记不可达，丢包轨显示完整红色 bucket，不制造 `0 ms` 或跨任务数据。
- Ping 监控中心的三网监控开关改用标准 Switch 并移至全局配置右上区域，支持键盘和 ARIA；切换仍只修改草稿，关闭不删除任务 2／3 ID。
- 单节点与批量继承流程移除重复的“恢复继承”入口；“继承全局”在完成后统一删除节点 override，取消编辑不会修改草稿。

### Compatibility and performance

- 继续使用既有 v3 配置、task identity、task-grouped Metric 查询、精确 pair fallback、缓存与单一 sample-aware scheduler；本版不新增生产依赖、Ping RPC、timer 或 subscriber。
- 补充四种卡片尺寸、正常／高延迟／部分与完全丢包、等待／缺失／错误／失效、tooltip 几何、Switch 草稿与 reload、继承取消／保存失败及请求不回归测试。

## [2.1.0] - 2026-09-02

### Changed

- 首页 Ping 显示由 1／2／3 项选择收敛为单任务与三网监控两种全局模式；关闭三网仅隐藏任务 2／3，不删除既有任务 ID。
- Ping 监控中心统一为简体中文，主筛选精简为全部、继承全局、单独配置和需要处理，并支持点击覆盖状态进行精确筛选。
- 重新排列全局任务配置、单节点配置和批量工具栏，保留搜索组合、跨筛选选择、未保存修改提醒与并发保存合并。
- NodeCard Ping 区域改为固定任务条，明确标示延迟和丢包双 20 格轨道；单任务及三网模式在 mini、compact、comfortable、large 与移动端保持稳定高度。

### Compatibility and correctness

- 新增不透明的 `nodeCardPingDisplayConfigV3`；v2.0 `displayCount=1/3` 分别迁移为单任务／三网模式，`displayCount=2` 保留前两项并把第三项明确留空，不自动猜测任务。
- v1／v2 设置原值继续保留，v3 迁移与序列化保持幂等；保存时只合并 v3 key，并在写入后重新读取验证。
- 正常任务不再重复显示“有效数据”；等待采样、暂无采样、更新失败、任务失效、未配置与 100% 丢包保持同一几何结构和严格 node／task identity。
- 任务目录按需预取，既有 task-grouped 查询、精确 pair fallback、缓存与调度管线保持不变；卡片尺寸和配置筛选切换不增加 Ping 请求。

### Credits

- 三任务信息层级和管理流程参考了 Komari-Theme-LuminaPlus 的公开行为；实现仍为 Glassmorphism Plus 架构内的 clean-room reimplementation，详见 [CREDITS.md](CREDITS.md)。

## [2.0.0] - 2026-09-02

### Added

- 首页节点卡支持按全局默认或每服务器 override 显示 1、2 或 3 个真实 Ping task，并完整适配 mini、compact、comfortable 与 large。
- 将现有心跳入口升级为统一 Ping Center：访客可查看公开概览，管理员可配置全局默认、单服务器 override 与多服务器批量设置。
- 新增版本化、不透明的 `nodeCardPingDisplayConfigV2`，含严格 parser、validator、deterministic serialization、coverage 与 orphan recovery。

### Changed

- 首页 Ping 数据改为 task-grouped 多 entity batching、精确 pair fallback、共享 Promise／cache／persistent snapshot，以及单一 sample-aware scheduler。
- 列表模式显示第一个有效任务；详情页继续使用既有 aggregate Ping 图表，不把首页 selected-task 设置错误带入详情查询。
- 测试构建不再生成 installer；只有正式 `bun run build` 会创建版本化本地 ZIP，避免覆盖历史 release artifact。

### Compatibility and security

- v1.x `nodeCardPingTaskBindings` 自动迁移为一任务显示且原始 bytes 保留，升级与降级均不丢设置。
- 保存前重新读取最新管理员 settings，只 merge v2 key，并重新读取验证；401／403、logout、快速重新登录与 in-flight request 均按 session 隔离。
- 每个 task 必须真实包含节点 UUID；Metric、Legacy、cache 和 fallback 均保持精确 node／task identity，不混入 aggregate 或其他任务数据。
- 保留 `0 ms`、`0%`、`100% loss`、PENDING／DATA／CONFIRMED_MISSING、late backfill、outage gap 与长范围历史语义。

### Credits

- 多 Ping 配置与加载体验参考了 Komari-Theme-LuminaPlus 的公开行为；实现为 Glassmorphism Plus 架构内的 clean-room reimplementation，详见 [CREDITS.md](CREDITS.md)。

## [1.4.0] - 2026-08-24

### Changed

- 选择性同步上游 Glassmorphism v3.3.6：平铺地图不再强制固定六张总览卡片，而是遵循 Plus 的总览卡片配置和顺序。
- 选择性同步上游 Glassmorphism v3.3.7：历史查询中 `net.total.up` 与 `net.total.down` 使用每个 bucket 的最后值，普通 gauge 保持平均聚合。
- 区分包含不同 per-metric aggregation 的请求缓存键，并强化不支持新参数时的 Legacy fallback。
- 防止快速切换历史范围时，较早的慢响应覆盖较新的选择。

### Documentation

- 主 README 改为 Plus 自有身份、功能、安装、兼容性和版本体系。
- 新增 Plus-only CHANGELOG 与上游同步记录，重整维护者、原作者和 LICENSE 边界。
- 明确 v1.4.0 GitHub Release 不附加客户安装 ZIP；installer 只在本地生成和验证。

## [1.3.6] - 2026-08-14

- 为 30 天 Ping 范围加入多层历史覆盖，在保留近期细节的同时覆盖完整查询区间。
- 长范围数据继续保留真实断网缺口，不用错误连线填补无数据时段。

## [1.3.5] - 2026-08-13

- 修正 30 天 Ping 图表的时间域，使横轴对应完整选择范围。
- 保留 outage gap，避免跨缺失区间绘制误导性连线。

## [1.3.4] - 2026-08-12

- 恢复 Ping 图表“平滑峰值”控制。
- 为 Ping 图表加入 7 天与 14 天范围。
- 修复 iPhone Safari safe-area、弹窗与路由切换后的底部异常区域。

## [1.3.3] - 2026-08-11

- 将首页 Ping 时间桶区分为 `PENDING`、`DATA` 与 `CONFIRMED_MISSING`。
- 支持真实迟到样本回填，避免新采样尚未写入时过早显示为缺失。
- 保留真实空桶，不复用旧值或伪造时间戳。

## [1.3.2] - 2026-08-11

- 调整 Ping 面板和移动端布局对齐。
- 统一本地发布工作区、release snapshot 与版本化安装包路径。

## [1.3.1] - 2026-08-11

- 修正旧快照和不同任务缓存串用，避免切换后显示过期 Ping 结果。
- 加强 managed theme 选择控件与卡片趋势条几何一致性。

## [1.3.0] - 2026-08-11

- 选择性吸收上游 v3.3.4／v3.3.5 的适用修复，同时保留 Plus 行为。
- 统一 Ping 丢包语义、任务顺序与指定任务 fallback。

## [1.2.1] - 2026-08-07

- 加入以节点 UUID 为中心的每节点 Ping task 绑定。
- 候选任务根据后端 `task.clients` 关系过滤；首页按节点读取指定任务并在失效时回退原聚合。

## Historical tags - 2026-07-31

Git tags `1.0`、`1.1` 与 `1.2` 指向同一历史 commit。现有证据不足以为这三个 tag 分别重建独立、可靠的变更列表，因此这里只保留历史事实，不推测具体修复内容。

[2.7.3]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.7.2...v2.7.3
[2.5.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.3.1...v2.5.0
[2.3.1]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.3.0...v2.3.1
[2.3.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v1.4.0...v2.0.0
[1.4.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v1.3.6...v1.4.0
[1.3.6]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.6
[1.3.5]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.5
[1.3.4]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.4
[1.3.3]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.3
[1.3.2]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.2
[1.3.1]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v1.3.1
[1.3.0]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/1.3.0
[1.2.1]: https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/1.2.1
