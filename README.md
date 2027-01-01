<div align="center">

# 🌌 Komari Glassmorphism Plus

面向 Komari Monitor 的增强玻璃拟态主题，重点强化每节点 Ping 任务绑定、长时间历史、性能、移动端体验和日常运维能力。

![Version](https://img.shields.io/github/v/release/VoyagerProbe/Glassmorphism-Plus?style=for-the-badge&label=release&color=10b981)
![Vue](https://img.shields.io/badge/Vue-3-42b883?style=for-the-badge&logo=vue.js)
![Vite](https://img.shields.io/badge/Vite-7-646cff?style=for-the-badge&logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-38bdf8?style=for-the-badge&logo=tailwindcss)
![Bun](https://img.shields.io/badge/Bun-%3E%3D1.2-000000?style=for-the-badge&logo=bun)
![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)

**[功能概览](#-功能概览)** ·
**[安装与升级](#-安装与升级)** ·
**[兼容性](#-兼容性)** ·
**[本地开发](#️-本地开发)** ·
**[版本历史](CHANGELOG.md)**

![Glassmorphism 原作者 sanrokamlan 主题预览](https://raw.githubusercontent.com/VoyagerProbe/Glassmorphism-Plus/main/docs/preview.png)

</div>

---

## 🚦 项目状态

| 项目               | 当前状态                                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 当前 Plus 版本     | **v3.1.3（正式发布）**                                                                                                                                   |
| Latest             | [v3.1.3](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.3)                                                                         |
| 上游同步基线       | [sanrokamlan Glassmorphism v3.3.7](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism/releases/tag/v3.3.7)                                   |
| 当前维护者         | [VoyagerProbe](https://github.com/VoyagerProbe)                                                                                                          |
| 适用平台           | [Komari Monitor](https://github.com/komari-monitor/komari)                                                                                               |
| 已验证 Komari 版本 | **1.6.0、1.5.1、1.5.0-fix1、1.5.0、1.4.3**（具体平台与验证范围见下文）                                                                                   |
| 技术栈             | Vue 3、TypeScript、Vite 7、Tailwind CSS 4、Pinia、ECharts、Bun                                                                                           |
| 源码发布           | GitHub `main` 与 [v3.1.3 Release](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.3)                                                |
| 客户安装包         | [Glassmorphism-Plus-release-3.1.3.zip](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/download/v3.1.3/Glassmorphism-Plus-release-3.1.3.zip) |

Glassmorphism Plus 是独立维护的 Glassmorphism 衍生主题。Plus 使用自己的版本体系，上游 v3.3.7 代表当前同步基线。同步来源、选择性合并和署名详见 [UPSTREAM.md](./UPSTREAM.md)。

### ✨ 最新版本 · v3.1.3

- **不可达圆点**　在深色模式下使用蜜橙色，在浅色模式下使用琥珀黄色。
- **不可达区间**　不可达点阵与无采样斜纹的上下边缘对齐。每列保留五个等距圆点，选中不可达区间时，蓝色选框完整包住点阵。
- **部分丢包**　红色线段与相邻的蓝色曲线保持相同粗细，单个时段的丢包也不再额外加粗。

[查看完整更新内容 →](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.3)

---

## 📸 预览

首页与配色中心截图来自 v3.1.0，节点、监控记录和访客网络信息均为演示数据。

### 首页与三网监控

#### 传统模式

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.nodeimage.com/i/PH5jxQyWGwuRtxNo3KVTILBqD5L6485y.png">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.nodeimage.com/i/7PfvGIVKXdhRwuZr6g2XiY7yI6jimrS4.png">
  <img alt="传统模式下的三网延迟和丢包色块" src="https://cdn.nodeimage.com/i/7PfvGIVKXdhRwuZr6g2XiY7yI6jimrS4.png" width="100%">
</picture>

每条线路上排显示延迟，下排显示丢包。悬停在色块上可查看时段详情。 [浅色原图](https://cdn.nodeimage.com/i/7PfvGIVKXdhRwuZr6g2XiY7yI6jimrS4.png) · [深色原图](https://cdn.nodeimage.com/i/PH5jxQyWGwuRtxNo3KVTILBqD5L6485y.png)

<details>
<summary><strong>查看传统模式下的无采样与不可达提示</strong></summary>

[![传统模式下的无采样提示](https://cdn.nodeimage.com/i/7U7Vngn6HXvYgKGeZ6QPvBDG0LIGjdXH.png)](https://cdn.nodeimage.com/i/7U7Vngn6HXvYgKGeZ6QPvBDG0LIGjdXH.png)

**无采样**表示该时段没有采样数据，无法据此判断线路是否中断。

[![传统模式下的不可达提示和 100% 丢包率](https://cdn.nodeimage.com/i/m0wrvgEQIixBvPDvtv5PCzoMHEKncNsC.png)](https://cdn.nodeimage.com/i/m0wrvgEQIixBvPDvtv5PCzoMHEKncNsC.png)

**不可达**表示该时段的探测全部失败，丢包率为 100%。

</details>

#### 延迟趋势

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.nodeimage.com/i/jTJ9phcth1YpXEKj6NITEgwInCtBXnCn.png">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.nodeimage.com/i/gzQII4lgFhPdxRvokQY3ScomqBh73eWL.png">
  <img alt="最近一小时的延迟曲线和异常标记" src="https://cdn.nodeimage.com/i/gzQII4lgFhPdxRvokQY3ScomqBh73eWL.png" width="100%">
</picture>

图中以 1 小时为例。固定时段后，可对比三条线路的延迟和丢包率。 [浅色原图](https://cdn.nodeimage.com/i/gzQII4lgFhPdxRvokQY3ScomqBh73eWL.png) · [深色原图](https://cdn.nodeimage.com/i/jTJ9phcth1YpXEKj6NITEgwInCtBXnCn.png)

#### 事件表

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.nodeimage.com/i/PjRI8xvRrtomGStch6CD33KFtZMKG6YW.png">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.nodeimage.com/i/hwKQxdzNUBVujw1L8lXArGuoOXE8U8Ny.png">
  <img alt="按时段和线路排列的异常记录" src="https://cdn.nodeimage.com/i/hwKQxdzNUBVujw1L8lXArGuoOXE8U8Ny.png" width="100%">
</picture>

按时段和线路查看丢包、不可达和无采样记录。 [浅色原图](https://cdn.nodeimage.com/i/hwKQxdzNUBVujw1L8lXArGuoOXE8U8Ny.png) · [深色原图](https://cdn.nodeimage.com/i/PjRI8xvRrtomGStch6CD33KFtZMKG6YW.png)

### 配色中心

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.nodeimage.com/i/qDx2xxosEp7UFQ9alJKuLsIaZTzAp3eP.png">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.nodeimage.com/i/ozylPqN5f4cnNi2HRcfZOu8gbrFIdlsY.png">
  <img alt="管理员调整卡片颜色和透明度时的实时预览" src="https://cdn.nodeimage.com/i/ozylPqN5f4cnNi2HRcfZOu8gbrFIdlsY.png" width="100%">
</picture>

管理员可分别调整浅色和深色配色，保存前可实时预览效果。 [浅色原图](https://cdn.nodeimage.com/i/ozylPqN5f4cnNi2HRcfZOu8gbrFIdlsY.png) · [深色原图](https://cdn.nodeimage.com/i/qDx2xxosEp7UFQ9alJKuLsIaZTzAp3eP.png)

<details>
<summary><strong>查看访客版配色中心</strong></summary>

[![访客查看全站浅色和深色配色](https://cdn.nodeimage.com/i/j9V1TJbdPs2r9cjCTT3vBJ7jAybJXHJE.png)](https://cdn.nodeimage.com/i/j9V1TJbdPs2r9cjCTT3vBJ7jAybJXHJE.png)

访客可查看两套配色的色值，只有管理员能修改并保存。

</details>

<details>
<summary><strong>查看延迟监测中心：任务配置与任务概览</strong></summary>

### 延迟任务配置

[![Glassmorphism Plus 延迟任务配置预览](https://cdn.nodeimage.com/i/smXmmmmP89tYoBsGYnHnnHtXrLHisDxw.png)](https://cdn.nodeimage.com/i/smXmmmmP89tYoBsGYnHnnHtXrLHisDxw.png)

### 延迟任务概览

[![Glassmorphism Plus 延迟任务概览预览](https://cdn.nodeimage.com/i/Tah3jwF2c6RkVIg0EJBflMeUi2a91XPF.png)](https://cdn.nodeimage.com/i/Tah3jwF2c6RkVIg0EJBflMeUi2a91XPF.png)

</details>

---

## ✨ 功能概览

保留原版 Glassmorphism 的玻璃拟态界面与节点展示能力，重点增强每节点 Ping 任务配置、三网监控和日常浏览体验。

- **节点监控**：支持卡片与列表视图，查看 CPU、内存、磁盘、流量及运行状态；提供多尺寸卡片、分组、搜索与收藏。
- **延迟与丢包**　每个节点可绑定一条或三条线路。传统模式用双排色块显示最近 1 小时，每格 3 分钟。延迟趋势可逐格查看读数，固定不可达时段后显示连续时长。事件表按时间倒序列出异常，每页 3 条。
- **展示方式**　管理员在「05 · 节点卡片、列表与快捷控制」设置「首页延迟与丢包展示模式」，初始为传统。访客的切换只在当前标签页生效，不改动全站设置、任务绑定或探测频率。
- **延迟趋势展示时长**　可选 1、2、3、4、6 小时，默认 3 小时。每个数据点分别汇总 2、2、3、4、5 分钟的探测结果。
- **事件表展示时长**　可选 1、4、6、8、10 小时，默认 6 小时。每柱分别覆盖 3、12、18、24、30 分钟。查看整柱可了解汇总情况，点击下方记录可定位到原始的 3 分钟时段。
- **统一任务管理**：在“延迟监测中心”查看任务覆盖情况，支持全局默认、单节点配置和多节点批量配置，配置保存仅限管理员。
- **详情与历史图表**：查看节点硬件、系统信息和历史指标。首页预览和节点详情的 Ping 图表均支持手动刷新，保留任务选择、时间范围与图表设置。支持 1 小时至 30 天及自定义范围、平滑峰值。
- **外观与移动端**：支持浅色、深色、北京时间自动模式，以及地球／地图、自定义背景与布局；兼顾电脑和手机浏览。
- **前台配色中心**：所有访客可只读查看公开站点配色，仅验证过权限的管理员可编辑和保存；保留翡翠、柔和、高对比、午夜与自定义，以五个色点按钮精确编辑浅深十色。编辑底部仅有取消／保存，关闭撤销未保存预览；不提供个人浏览器配色覆盖，后台原配色字段继续保留。详见[配色说明](docs/palette-center.md)。
- **费用与辅助工具**：查看节点费用、剩余价值与到期提醒，提供节点对比、健康摘要和视图导出，并支持配置访客可见内容。
- **访客网络**：首页工具栏提供常驻入口，支持双栈查询、手动刷新、归属地、运营商、ASN、网络类型和 IP 纯净度。双栈优先 IPv4；「显示访客信息」仅控制底部信息和左下角卡片。

> **第三方查询与隐私**：浏览器通过 IP.SB 获取 IPv4 和 IPv6，必要时由 ipify 补查。ipwho.is、ipapi.co、IP.SB 等提供归属资料；访客的公网主地址会发送至 ipnet.coffee 获取纯净度评分（0–100，越高越好）。两类查询独立，结果仅供参考，实际可用性受网络和服务限制。

_实际可回看的历史范围取决于后端保留时间、返回精度和已有采样记录。缺少采样无法证明线路中断。_

原版主题由 sanrokamlan 开发，Plus 由 VoyagerProbe 继续维护。来源与致谢见 [UPSTREAM.md](UPSTREAM.md) 和 [CREDITS.md](CREDITS.md)。

---

## 📦 安装与升级

正式源码仓库：<https://github.com/VoyagerProbe/Glassmorphism-Plus>

### 重要说明

- **[v3.1.3 正式版](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.3)** 的唯一客户安装包是 [Glassmorphism-Plus-release-3.1.3.zip](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/download/v3.1.3/Glassmorphism-Plus-release-3.1.3.zip)。
- 安装包于 2027-01-01（北京时间）发布，大小为 7,706,885 字节。SHA-256 为 `b52cb3ad18b76a2218d66f3021b2a1dfce985bc26ab75f41f5abfe8d9e28b4d1`。
- GitHub 自动生成的 **Source code (zip)** 是源码快照，**不是** Komari 可安装主题包。
- Komari 的远程仓库导入流程应使用正式 Release 中的 installer asset；仍不要用 GitHub 自动生成的源码压缩包代替。

### 方式一：本地生成安装包

维护者生成试装候选请遵守 [两阶段流程](CODEX.md#11-two-stage-candidate-validation-and-publication-policy)：先使用独立工作目录，避免覆盖同版本旧 ZIP。已安装锁定依赖时只需生产编译：

```bash
bun run build-only
```

生产打包插件会在构建目录的上一级创建客户安装 ZIP，再交付至新的候选编号目录：

```text
<version>/Glassmorphism-Plus-release-<version>.zip
```

更新后的本地构建包根目录直接包含：

```text
komari-theme.json
preview.png
LICENSE
dist/
```

随后在 Komari 后台进入“主题管理 → 上传主题”，选择该 ZIP 并启用 **Komari Glassmorphism Plus**。

v2.8.3 安装包原样附带既有 LICENSE，并校验内容一致性；已发布的 v2.8.2 安装包未包含 LICENSE，本轮不替换其历史资产。

### 方式二：使用 GitHub Release 安装包

从对应版本的 [GitHub Release](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases) 下载 `Glassmorphism-Plus-release-<version>.zip`，核对版本与发布记录后可直接在 Komari 后台上传。不要用 GitHub 的 Source code zip 代替。

### 升级提示

- 升级前记录当前 managed theme 设置，尤其是每节点 Ping 任务绑定。
- v1.x 的单任务绑定会自动兼容为 v2 的一任务配置，原始 v1 key 不会被重写或删除。
- 上传新 ZIP 后确认站点名称、首页布局、`pingsettings`、节点详情和 Ping 长范围数据。
- Komari 后台显示的主题版本取自根目录 [`komari-theme.json`](komari-theme.json) 的 `version`。

### Komari 官方 Theme Market

本项目已收录，标识保持 `glassmorphism-plus`。正式 Latest 的版本／下载／校验值由官方市场流程同步，实际收录版本以市场目录为准；简介和预览图不随版本自动同步，README 首页图片不影响市场 preview。[人工更新资料](docs/theme-market-submission.md)供维护者本人更新既有条目，历史核验记录见 [Theme Market 检查报告](docs/theme-market.md)。

---

## 🧩 兼容性

| Komari 版本     | 状态                     | 说明                                                                                                                                                               |
| :-------------- | :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.6.0**       | **Verified with limits** | 官方 Linux／Windows 同包新安装、v2.8.4 升级、配色／Ping 保存、HTTP／WebSocket 重连与静态资源通过；平台与设备覆盖范围见[记录](docs/compatibility/komari-1.6.0.md)。 |
| **1.5.1**       | **Verified with limits** | 官方 Linux／Windows 同包实装、升级、两入口 Ping、HTTP／WebSocket、后台与 `/admin` 转址通过；沿用当前在线 Worker 合同。                                             |
| **1.5.0-fix1**  | **Verified with limits** | 普通浏览与图表／配置通过；WebKit 手机仿真通过。同 origin 从 1.5.0 升级仍复现旧 Worker 导航限制。                                                                   |
| **1.5.0**       | **Verified with limits** | 普通浏览与图表／配置通过；已有官方 PWA Worker 的普通刷新可能仍返回默认主题。                                                                                       |
| **1.4.3**       | **Verified**             | 官方二进制隔离实装；公开数据、Metric／Legacy、配置、HTTP／WebSocket 保护回归通过。                                                                                 |
| **1.2.6–1.4.2** | **Best effort**          | 保留能力检测与 Legacy fallback，但没有对每个中间版本执行完整回归矩阵。                                                                                             |
| **1.2.5**       | **Not tested**           | 保留旧 records／Ping fallback；该版本缺少当前主要 `queryMetrics` 能力，不作完整兼容承诺。                                                                          |

下表汇总历次验证记录，不表示本次已在每个平台重新验证。兼容状态只描述已取得的测试证据，不是整个后端系列、所有数据库、反代或实体设备的保证。[v3.0.0 验证及旧后台未知字段边界](docs/compatibility/komari-1.6.0.md)与 [v2.8.4 历史同包验证](docs/compatibility/komari-1.5.1.md)分开记录；测试使用隔离 SQLite 与合成节点。1.6.0 已移除旧访客审计等能力，Plus 不恢复这些接口。上述官方 PWA 限制为[最初适配记录](docs/compatibility/komari-1.5.md)；当前同地址 Worker 兼容层及离线能力影响见[启动兼容说明](docs/compatibility/service-worker.md)，不清空浏览器数据。部署前建议在测试环境检查首页、节点详情、Ping、配色和后台；自动化结果不等于所有实体设备均已验证。

---

## 🛠️ 本地开发

以下是开发与验证工具，不是试装前的必跑清单。第一阶段仅离线编译、核对安装包和完整隐私。具体候选试装获批后，按 [CODEX.md §11](CODEX.md#11-two-stage-candidate-validation-and-publication-policy) 选择受影响范围。

```bash
bun install --frozen-lockfile
bun run dev
bun run lint
bun run build
```

- `bun run lint` 为只读检查；需要主动修复时另用 `lint:fix` 并检查 diff。
- `bun run test:visual`／`bun run test:webkit` 使用同一份已核对的 dist，不再自动编译。按需指定测试文件或 `--grep`，不得盲目更新基准。
- [Code Quality](.github/workflows/quality.yml) 按整次变更选择检查，手动可选专项或 `full`。纯说明文档保留隐私和内容核对；安装预览图不是纯文档。发布后仅核验发布结果、获批原包和说明，不重复构建。
- `bun run build` 包含类型检查和生产编译；`bun run build-only` 是单独的 Vite 编译。客户包须在隔离的版本目录生成，不得覆盖已试装的包。
- 首次运行浏览器测试可能需要 `bunx playwright install chromium`。
- 正式发布阶段的 `bun run release:prepare` 验证现有安装包并建立过滤后的本地快照，两者均不加入 Git。只上传用户试装批准的原 ZIP，随后回下载复核大小、SHA-256、结构、manifest 与隐私。

源码边界与 AI 开发规则见 [AGENTS.md](AGENTS.md)；前端目录规则见 [src/AGENTS.md](src/AGENTS.md)。

---

## 📝 版本历史

当前版本更新见上方「最新版本 · v3.1.3」。

<details>
<summary><strong>📚 查看历史版本更新</strong></summary>

<br>

### v3.1.2

- **延迟趋势**　移除曲线下方的摘要行及占位。正常延迟用青蓝线，部分丢包用红色线段，两者下方都保留蓝色渐变。不可达用细点阵，无采样用斜纹。
- **查看时长**　悬停查看单格。点击或轻触点阵固定时段，蓝框圈出连续不可达区间。所选线路的蓝色波形图标旁显示「不可达 9m」等读数。解除固定后隐藏时长。
- **丢包率文字**　延迟趋势与事件表使用相同分级。0.0% 保持正常，0.1% 至 10.0% 为黄色，10.1% 至 69.9% 为橙色，70.0% 至 100% 为红色。
- **事件表**　全窗、概览柱和明细分别按当前读数显示颜色。点击明细仍能定位到具体的 3 分钟。

[查看完整更新内容 →](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.2)

### v3.1.1

- **首页回看时长**　管理员可分别设置延迟趋势和事件表的展示时长。传统模式保留最近 1 小时，首页工具栏仍可直接切换三种模式。
- **延迟趋势**　默认回看 3 小时，最长 6 小时。曲线按所选时长调整统计间隔，保留峰谷和断点。暖橙色柔光表示部分丢包，红色方括号表示不可达，斜纹表示无采样。连续异常仍可逐格查看或从摘要定位。
- **事件表**　默认回看 6 小时，最长 10 小时。各档固定 20 根概览柱。悬停或固定柱子，当前页对应的异常记录会一起高亮。点击记录可查看具体的 3 分钟。
- **历史数据**　改进不同精度历史记录的读取，减少遗漏仍可用的分钟数据。悬停概览柱时直接在卡片内显示时段与读数。
- **主题内更新说明**　点击右下角的「更新内容」，即可在当前页面阅读与 GitHub Release 一致的完整说明。

[查看完整更新内容 →](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.1)

### v3.1.0（预发布）

本版最初于 2026-12-13 正式发布。v3.1.1 上线后，v3.1.0 的 GitHub Release 调整为预发布，原标签及安装包保留。

- **首页 Ping 展示升级**：新增「延迟趋势」与「事件表」两种展示模式，保留传统模式。管理员可设置全站默认展示方式，访客可在首页工具栏直接切换。
- **延迟趋势与事件记录**：支持近 1 小时的延迟曲线、异常记录汇总、分页查看、指定时段定位及多线路联动。优化首页延迟趋势曲线，让波峰和波谷过渡更自然，保留各时段原有的延迟读数和异常标记。
- **采样状态优化**：每条线路独立显示「等待采样」，保留已有正常结果和历史异常记录，通过不同颜色及图形区分部分丢包、不可达和无采样状态。
- **Ping 图表手动刷新**：首页延迟 / 丢包预览弹窗与节点详情页新增手动刷新功能，优化任务摘要及图表交互。
- **访客网络与 IP 纯净度**：新增独立的访客网络入口，支持 IPv4、IPv6、归属地、运营商、ASN、网络类型及 IP 纯净度评分。
- **界面与移动端优化**：改进延迟及丢包率的自适应排版，在极窄屏幕上用时钟提示等待采样，兼顾四档卡片密度，修复长 IPv6 地址重叠及部分状态文字受到挤压的问题。优化桌面端访客网络栏的固定宽度，完整显示 IPv4 地址，并对超长 IPv6 地址进行末尾省略。

[查看 v3.1.0 发布说明 →](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.1.0)

### v3.0.3

- 首页 Ping 任务摘要用蓝色波形表示延迟、紫色柱状图表示丢包，与下方两条轨道的图标一致。数值、单位、读屏标签和信息入口保持不变。
- 修复部分任务名称首字母显示不完整的问题。名称较长时仍从末尾省略。

[查看 v3.0.3 发布说明](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases/tag/v3.0.3)

### v3.0.2

- 首页 Ping 弹窗和节点详情页按当前节点的任务 ID 显示名称与选择；保留合法的数字名称，不会把已删除的同名任务历史拼给新任务。
- 超过 1 天的历史图只为缺少样本的当前任务补入近期实测点；1 天及更短窗口使用自己的查询结果。保留真实时间、断点与最新延迟，不用摘要造线，不把全丢包画为 0 ms。
- 访客信息面板随包提供原有固定图标，连续打开详情页时不再为这组图标访问外部图标服务。其他图标和定位服务沿用原有方式。

### v3.0.1

- 首页 Ping 轨道以蓝色波形标示延迟、紫色柱状图标示丢包，保留右侧摘要和信息入口。两轨各 20 格，左旧右新；格高按 mini、compact、comfortable、large 分别为 4、5、6、6 px。
- 配色中心调整控件间距、排版和分组。访客仍为只读；管理员可预览、取消、保存并读回全站配色，完整合并设置，保留 Ping 绑定与其他配置。
- 保留点阵旋转地球、VPS 国旗、三网监控、历史图表及现有 Service Worker。正式包在 Windows 官方 Komari 1.6.0 上通过新装与同版本升级；Linux 官方五版本矩阵通过，验证包解压内容与正式包一致。测试环境边界见[兼容记录](docs/compatibility/komari-1.6.0.md)。

### v3.0.0

- 维持 v2.8.4 的卡片材质、深浅配色、阴影与标准图表颜色，保留六项总览、四档卡片密度及三任务六排历史。
- 首页配色中心入口对所有访客可见，位于延迟监测中心与后台管理之间；未获管理权限时只读查看站点配色，管理员验证后可通过五个色点按钮、RGB／HEX、精确透明度及十键 JSON 编辑全站配色。
- 配色统一为全站默认，取消个人覆盖与范围切换；“导入”只更新草稿预览，移除手动重新读取按钮。点击保存直接验证管理权限、完整合并并读回核对，保护 Ping 绑定和未知设置；成功提示 5 秒后自动关闭，也可手动关闭。旧个人配色记录原样保留但不再生效。
- 保留原方案、自定义颜色、背景、三段模式、监控数据逻辑与 `/sw.js` 在线兼容层；完成固定 Komari 1.6.0 兼容检查，范围见[兼容记录](docs/compatibility/komari-1.6.0.md)。

### v2.8.4

- 修复移动端窄屏首页 Ping 弹窗和节点详情页关闭“丢包数据”后的时间刻度重叠；单图沿用双图避让策略，不改变采样与请求逻辑。
- 完成 Komari 1.5.1 官方发行版兼容验证，并保留 1.5.0-fix1、1.5.0 和 1.4.3 对照；范围见[兼容记录](docs/compatibility/komari-1.5.1.md)。
- 保留 Header 美化提示、Ping 圆点标签、精简页脚、Service Worker 黑屏兼容及现有主题设置。

### v2.8.3

- 优化首页 Ping 延迟／丢包标签，改为蓝色／紫色圆点配合文字显示，保持固定 20 格及原有数据和触控交互。
- 恢复首页右上角工具按钮的美化提示，移除重复的浏览器原生提示，保留按钮操作与无障碍名称。
- 精简页脚版本信息，不再显示提交短哈希。
- 更新主题英文简介，并继续保持 `glassmorphism-plus` 市场身份与升级兼容。
- 保留 `/sw.js` 黑屏兼容处理、在线访问策略及现有主题设置。

### v2.8.2

- 完成 Komari 1.5.0／1.5.0-fix1 兼容验证，并继续兼容 1.4.3，覆盖主题安装、公开节点、历史图表、HTTP／WebSocket 与管理员配置。
- 增加 GPU 可选字段、真实零值及 Ping Metric 时间／丢包语义保护测试，保持现有数据读取、缓存与调度逻辑不变。
- 修复旧 Service Worker 缓存过期首页、引用失效 JS 导致的启动黑屏，保留同地址 `/sw.js` 兼容处理与浏览器自然更新路径。
- 移除独立手动恢复页面、专用脚本及首页提示，正常使用无需额外恢复页面。
- 保持登录状态、收藏、主题设置、三网 Ping 绑定、公开备注、双图与 Tooltip 触控交互不变，不清空用户资料。
- 完善旧 Worker 迁移、跨构建升级、主题往返与数据保护测试；Chromium／WebKit、Code Quality、完整视觉回归及 Tooltip 测试通过。

### v2.8.1

- 正式发布。
- 优化浅色主题首页节点卡片的内部信息块与 Ping 容器，以柔和的填充背景取代明显硬边框。
- 首页节点卡片新增公开备注标签，与在线时长、价格保持同款样式；空备注自动隐藏，长文本单行截断，不显示私有备注。
- 修复移动端共享 Tooltip 滚动时可能被兼容 mouseleave 提前关闭的问题，保留轻点关闭与桌面鼠标交互。

### v2.8.0

- 节点详情页新增丢包历史图，与延迟图共享任务选择、时间范围、底部图例和时间参考线。
- 新增默认开启的“丢包数据”按钮，关闭恢复单延迟图；首页 Ping 弹窗保持原有布局。
- 双图使用同一时间点的提示框，分别展示延迟与丢包；保留真实 0%、部分丢包、100% 丢包与数据空缺。
- 沿用现有 Ping 查询、缓存、调度与延迟处理；丢包图不参与峰值平滑，不从统计摘要或旧接口延迟猜测丢包。

### v2.7.4

- 优化节点详情页顶部响应式布局，长节点名称和服务商名称不再挤压节点切换控件。
- 移动端将节点切换器与服务商信息分行；PC 端将服务商归入身份区，切换器稳定右对齐。
- 修复 Ping 图表切换时间范围后任务选择重置的问题，同一节点内保留选择，切换节点后重新初始化。
- 保持节点数据读取、Ping 查询、缓存、调度和图表计算行为不变。

### v2.7.3

- 将当前维护者与项目链接统一更新为 VoyagerProbe，页脚版本署名简化为“版本号 · VoyagerProbe”。
- 修复 Ping 任务统计提示在深浅主题下的文字对比度，并保持全部统计内容与交互。
- 修复首页列表进入节点详情时，已显示的 Ping 趋势条在离场阶段短暂清空的问题。
- 保持现有数据读取、缓存、刷新与任务配置行为不变。

### v2.7.2

- 首页所有节点与任务现在同步显示同一最新三分钟时间槽；尚无真实样本的当前槽以“等待采样”呈现，不再因透明样式看似少一格。
- `WAITING_SAMPLE` 使用 v2.6.0 的中性灰占位；成功查询确认的 `NO_SAMPLE` 使用 v2.7.1 原延迟不可达红色斜纹；真实 `latency=null + loss=100%` 的 `UNREACHABLE` 延迟与丢包两轨统一为现有实心故障红。
- 等待采样、无采样、探测不可达、更新失败与任务失效保持独立语义；bucket Tooltip 与 ARIA 同步，迟到真实样本仍可原位恢复为数据或不可达。
- 本版不改动 Ping RPC、请求参数、Metric／Legacy、缓存、共享调度、三分钟 20 bucket 几何、任务绑定或长范围图表行为。

### v2.7.1

- 将成功查询后仍为空的已结束 Ping bucket 明确收敛为“无采样”，保持延迟／丢包空值且不参与平均，并与真实 100% 丢包状态区分。
- 当前采集桶与写入宽限期内的刚关闭桶继续等待；迟到真实样本仍可原位恢复为正常数据或不可达。
- 移除首页 Header 工具按钮重复的自定义 Tooltip，保留原生 `title`、`aria-label` 与键盘操作。
- 访客端主题切换改为“浅色模式／北京时间自动／深色模式”三个直接按钮；北京时间自动继续采用 UTC+8 的既有昼夜规则。
- 保持 Ping RPC、请求、缓存、调度、任务绑定和三分钟 bucket 几何不变。

### v2.7.0

- 修复节点详情页与首页 Ping 弹窗右侧显示无数据时间段的问题。
- Ping 图表以当前可见任务的最新可用数据作为显示终点，不再预留明显空白尾部。
- 统一详情页与首页弹窗的时间域规则，同时保留真实缺口、自定义范围和长时间历史。
- 提高浅色主题下首页 NodeCard 及内部信息区的边框清晰度，深色主题保持不变。
- 保持 Ping 数据读取、缓存、刷新和任务绑定行为不变。

### v2.6.0

- 将公开页面文案统一为“延迟监测中心”“延迟任务概览”和“延迟任务配置”。
- 移除延迟任务概览卡片中冗余的延迟／丢包摘要，集中展示任务信息与覆盖关系。
- 覆盖节点改为带标题、节点总数和自动换行胶囊标签的有界列表，长列表可在区域内滚动。
- 保持首页 NodeCard、三网监控、Ping bucket、Tooltip、任务绑定、API／RPC 与指标读取逻辑不变。

### v2.5.0

- 统一首页 Ping 为固定 20 个三分钟时间区间，并同时展示固定区间与真实采样时间。
- 隐藏未完成采样格的交互与 Tooltip，避免把等待状态误作历史数据。
- 重构移动端价值与费用明细，并修复 Komari 1.4.x 生产环境 JSON-RPC 基址。
- 加强 RPC、网络与初始化错误分类，保持可选功能故障隔离。

### v2.3.1（预发布）

- 新增不可达 Ping 目标的独立严重故障状态。
- 明确区分完全断线与高延迟／部分丢包。
- 使用即时自定义 Tooltip 替代浏览器原生 Ping Tooltip。
- 优化三位数延迟与 100% 丢包的显示空间。
- Release 开始提供经过校验的客户安装 ZIP。

### v2.3.0（预发布）

- 优化 Ping 延迟与丢包颜色等级。
- 避免正常跨区域高延迟被错误显示为严重故障。
- 重构 NodeCard 延迟／丢包标签和趋势轨道。
- 优化不可达任务与 100% 丢包状态。
- 保持固定 20 格趋势布局。

### v2.2.0（预发布）

- 加粗并固定 Ping 延迟／丢包历史格尺寸。
- 修复数值、hover、focus 和 Tooltip 导致历史格变形。
- 优化 100% 丢包、不可达及异常状态。
- 改善三网监控开关布局、无障碍与草稿／保存交互。
- 简化单节点继承配置，移除重复入口。

### v2.1.0（预发布）

- 将首页 Ping 配置简化为单任务／三网监控。
- 优化三网节点卡片的延迟、丢包和状态展示。
- 改进 Ping 监控中心、筛选、单节点与批量配置。
- Ping 配置界面统一使用简体中文。
- 增加 v2.0 多任务设置兼容迁移。

### v2.0.0（预发布）

- 重构首页 Ping 数据读取、缓存与刷新流程。
- 首页节点卡支持最多三项 Ping 任务。
- 增加全局默认、单节点覆盖及批量服务器配置。
- 四种节点卡片尺寸适配多 Ping 布局。
- 自动兼容旧 v1.x 单任务绑定。

### v1.4.0

- 选择性同步上游 Glassmorphism v3.3.6 与 v3.3.7。
- 平铺地图遵循 Plus 的总览卡片选择和顺序。
- 累计上传／下载历史在降采样时保留计数器语义。
- 重整 Plus 版本、兼容性与上游署名文档。

### v1.3.6（预发布）

- 修复 Komari Metric Store 中 30 天 Ping 图表历史覆盖不完整。
- 增加感知数据留存周期的多层 Ping 历史合并。
- 保留真实缺口与原始样本，并加强 Komari 1.4.x 汇总兼容性。

### v1.3.5（预发布）

- 修复 30 天 Ping 范围被后端部分日级汇总压缩成约 7 天的问题。
- 防止断连边界的失败探测被平均成虚假低延迟。
- 保留 7／14 天范围、平滑峰值、每节点 Ping 绑定与运行指标行为。

### v1.3.4（预发布）

- 恢复模态视图和节点详情中的 Ping 峰值平滑控制。
- 增加 7 天与 14 天 Ping 图表范围。
- 修复 iPhone Safari 底部黑边与 safe-area 问题。
- 提升移动端 Ping 弹窗和图表稳定性。

### v1.3.3（预发布）

- 区分等待采样、真实数据与确认缺失状态。
- 支持迟到 Ping 数据自动回填。
- 改善 NodeCard 与详情页的数据同步、冷启动和无痕模式表现。
- 保留 100% 丢包、20 格趋势与每节点独立 Ping 任务语义。

### v1.3.2

- 调整 Ping 面板和移动端布局对齐。
- 稳定 NodeCard Ping 趋势条的几何和状态呈现。
- 统一版本化 publish、release snapshot 与客户安装包准备路径。

### v1.3.1

- 修正旧快照和不同任务缓存串用。
- 避免任务切换后显示过期 Ping 结果。
- 加强 managed theme 选择控件与卡片趋势条几何一致性。

### 1.3.0（预发布）

- 选择性同步上游 Glassmorphism v3.3.4 与 v3.3.5。
- 修复指定 Ping 任务 100% 丢包时错误回退聚合数据。
- 优化首页延迟／丢包加载、缓存与自动刷新。
- 统一 Ping 任务顺序，并继续完善每节点独立任务绑定。

### 1.2.1（预发布）

- 加入以节点 UUID 为中心的每节点 Ping 任务绑定。
- 候选任务按后端 `task.clients` 关系过滤。
- 首页按节点读取指定任务，并在绑定失效时回退原聚合数据。
- 改善数据加载速度和自动更新体验。

### 1.2（预发布）

- 这是 Glassmorphism Plus 的早期测试 Release。
- 在原版 Komari Glassmorphism 主题基础上继续开发。
- 保留对原作者 [sanrokamlan-prog](https://github.com/sanrokamlan-prog) 的署名。

</details>

完整版本记录请查看 [CHANGELOG.md](CHANGELOG.md) 与 [GitHub Releases](https://github.com/VoyagerProbe/Glassmorphism-Plus/releases)。上游来源与选择性同步记录见 [UPSTREAM.md](UPSTREAM.md)。

---

## 🙏 Credits & License

- Glassmorphism Plus 维护者：[VoyagerProbe](https://github.com/VoyagerProbe)
- 原始 Glassmorphism 主题与维护者：[sanrokamlan](https://github.com/sanrokamlan-prog)
- 原始仓库：[sanrokamlan-prog/komari-theme-Glassmorphism](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism)
- License：[MIT](LICENSE)

详细贡献与版权边界见 [CREDITS.md](CREDITS.md)；上游同步策略见 [UPSTREAM.md](UPSTREAM.md)。原始 LICENSE 文本与版权声明保持不变。
