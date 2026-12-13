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

已绑定线路通过任务协调器读取，未绑定线路沿用节点聚合。延迟趋势将近一小时分为 30 个两分钟时段；传统和事件表保留 20 个三分钟时段。窗口边界和时段数共同区分快照。按节点、任务 ID 和时间戳将原始样本和细粒度汇总归入左闭右开区间，不拆分粗粒度均值。趋势最多显示最近两次丢包或不可达；事件表按时间倒序分页，每页三条，同一时段按配置顺序排列。光标处读数与整个窗口统计分开。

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
