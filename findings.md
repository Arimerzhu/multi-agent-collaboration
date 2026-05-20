# 发现

## 当前 WebSocket 实现分析

### 问题识别
1. **无自动重连机制** - `useWebSocket.ts` 中 `ws.onclose` 仅更新状态，不触发重连
2. **消息丢失风险** - 断线期间发送的消息会丢失
3. **重连状态不可见** - 用户不知道连接是否断开

### 代码位置
- 前端 Hook: `src/hooks/useWebSocket.ts`
- 后端服务: `server/src/services/ws-broadcast.ts`
- 状态管理: `src/store/index.ts` 中的 `connectionStatus`

### 改进方案对比

| 方案 | 优点 | 缺点 | 选择 |
|------|------|------|------|
| 简单定时重连 | 实现简单 | 对服务器压力大 | ❌ |
| 指数退避重连 | 负载均衡友好 | 实现稍复杂 | ✅ |
| 用户手动重连 | 无自动压力 | 体验差 | ❌ |

### 指数退避算法
```
delay = min(initialDelay * (2 ^ attempt), maxDelay)
```
示例序列：1s, 2s, 4s, 8s, 16s, 30s, 30s...

## 实现要点

### 需要修改的文件
1. `src/hooks/useWebSocket.ts` - 添加重连逻辑
2. `src/components/layout/TopNavbar.tsx` - 显示连接状态
3. `src/store/index.ts` - 添加重连计数器

### 状态流转
```
connecting -> connected -> disconnected -> reconnecting -> connected
                    \-> error (max retries reached)
```
