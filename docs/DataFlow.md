# v3 Data Flow

## Node data

```text
Komari RPC / API
  -> init manager
  -> nodes store
  -> visible node computed state
  -> HomeView / InstanceDetail / components
```

Logged-out users receive public rendering only. Hidden nodes are filtered through `nodesStore.visibleNodes` unless `appStore.privateFeaturesAllowed` is true.

## Provider metadata

```text
Component
  -> useNodeProviderMetadata()
  -> AuthService permission check when geo is requested
  -> ProviderService
  -> SharedCache
  -> Geo lookup / provider resolver
```

Geo lookup is gated by `allowGeoLookup` and, when supplied, a typed permission key. Cache keys include the geo mode, so public metadata-only resolution cannot reuse private geo-enriched entries.

## History and prediction

```text
Component
  -> useNodeLoadStats() / useNodePingStats() / PingChart
  -> optional AuthService permission check
  -> HistoryService
  -> RequestManager
  -> RPC / REST fallback
  -> PredictionService
```

Disk prediction uses `LOAD_RECORD_MAX_COUNT` by default, verifies the `diskPrediction` permission before loading private history, and does not run for logged-out public cards. Ping history is public and shares capped request-manager-backed loads keyed by node, time range, and `maxCount`.

## 首页 Ping 展示

后台第 05 组的 `nodeCardPingDisplayMode` 决定站点默认模式。旧名称「双轨时间轴」和「延迟趋势」都映射到 `timeline`，未知值回退到「传统」。工具栏按标签页、安装路径和站点默认值记忆访客的选择，与卡片或列表视图、搜索条件相互独立。读取配置时不迁移或写回设置。

传统模式固定 1 小时、20 个三分钟时段。延迟趋势可选 1/2/3/4/6 小时（默认 3），分别按 2/2/3/4/5 分钟统计（30/60/60/60/72 点）；事件表可选 1/4/6/8/10 小时（默认 6），每 3 分钟一格，从窗口起点依次每 1/4/6/8/10 格组成一柱，固定 20 柱。旧 12 小时事件表配置只在读取时映射为 10 小时，不回写设置。两者共用时钟与按任务分批的调度器，未绑定节点保留任务身份后再汇总。按站点、会话、节点、任务、模式、步长、窗口和精度隔离请求与快照，按真实时间戳合并近期数据。以整格重读最近的重叠区。长查询精度不足、返回截断或真实读数明显缺头时，按节点批次串行补查有限区段；无法核实的前缀不认定为无采样，不把粗粒度均值拆入多个时段。趋势只列最近两次异常；事件表按明细时间倒序、线路顺序分页，每页三条。悬停或点柱时由标题与读数展示加权汇总，不弹出日期和子时段浮层；保留无障碍明细。点记录固定原明细并联动各线路。

节点详情与预览共用 `PingChart`。手动刷新按当前滚动或固定范围重新读取目录、统计、配对序列及必要的短窗口或兼容数据。仅当前批次可以写入缓存。临时请求失败时保留原图；拒绝访问、会话变化或切换节点时清空。

## 访客网络

首页工具栏独立于页脚和左下角的访客信息开关。浏览器并行获取 IPv4 和 IPv6，并按当前公网主地址分别查询归属资料和 ipnet.coffee 纯净度评分。切换地址后旧请求不能覆盖新结果。资料仅在页面内存中短暂缓存，评分不可用时不以零分代替。

## Snapshot export

```text
SnapshotExportPanel
  -> AuthService permission check
  -> optional export secondary password
  -> Provider metadata lookup with snapshot export permission
  -> SnapshotService
  -> CSV helper / JSON download
```

## Request lifecycle

History requests are keyed by record type, node UUID, time range, and `maxCount`. The shared request manager deduplicates identical in-flight requests, enforces the global concurrency cap, applies timeout/retry policy, and exposes abort hooks used when shared load-history subscribers are released.
