# Project Memory

## Project Overview
多智能体协作平台 — 基于 Claude Agent SDK 的 Web 应用，支持多角色 AI 协作。技术栈：React + Vite + TailwindCSS 前端，Express + WebSocket 后端，JSON 文件持久化。支持 MCP 协议、CLI 工具、Tool Use、API 工具集成。

## Current Status
已完成设计风格向悟空AI桌面端靠拢，并完善了错误处理和加载状态。核心功能完整，视觉体验提升。

## Completed Items
- 2026-05-08: 初始化项目骨架（React + Vite + TypeScript）
- 2026-05-08: 搭建 Express + WebSocket 后端服务（端口 3001）
- 2026-05-08: 实现项目/角色/策略/文件 CRUD API
- 2026-05-08: 创建 JSON 文件存储服务（server/src/services/store.ts）
- 2026-05-08: 创建共享类型定义（src/types/index.ts + server/src/types.ts）
- 2026-05-08: 实现 Zustand 全局状态管理（src/store/index.ts）
- 2026-05-08: 创建 6 个功能面板组件（RolePanel、StrategyEditor、OrchestrationView、FileBrowser、LogPanel、ChatPanel）
- 2026-05-08: 创建工具配置面板（ToolConfigPanel）支持 MCP/CLI/API/内置工具
- 2026-05-08: 创建工具集成抽象层（server/src/services/tool-provider.ts）
- 2026-05-08: 创建 agent-runner 执行引擎 Mock 模式（server/src/services/agent-runner.ts）
- 2026-05-08: 端到端验证通过：创建项目→配置角色→创建策略→执行→查看日志
- 2026-05-17: 更新主题配色（灰色调背景+蓝色强调色），适配悟空AI风格
- 2026-05-17: 重构所有组件样式（圆角、阴影、间距优化）
- 2026-05-17: 完善 store 错误状态管理
- 2026-05-17: 更新 RolePanel 加载/错误 UI 及重试功能
- 2026-05-17: 完整实现 LogPanel 组件（筛选、自动滚动）
- 2026-05-17: 创建 task_plan.md、findings.md、progress.md 进度文件
- 2026-05-17: 创建 summary.html 移动端友好总结页面

## In Progress
无当前进行中任务，等待用户指示下一步方向。

## Task List
1. 角色上下文压缩（自动摘要长对话）— 中等复杂度
2. 执行暂停/恢复/重试机制 — 中等复杂度
3. 文件选择性读取（角色按配置读取特定文件）— 低复杂度
4. 响应式布局适配 — 低复杂度
5. ~~错误处理和加载状态完善~~ — 低复杂度 ✅ **已完成**
6. 接入真实 Claude API 替换 Mock 模式 — 需 API Key
7. MCP Server 连接实现 — 中等复杂度
8. 策略预设模板加载修复（当前 preset JSON 拼接问题）— 低复杂度

## Key Decision Log
- 2026-05-08: 选择 Claude Agent SDK 作为核心 agent 框架（而非 LangChain/OpenAI）
- 2026-05-08: 使用 Mock 模式模拟角色输出，后续再接入真实 LLM API
- 2026-05-08: 端口分配：前端 5173（Vite 默认），后端 3001
- 2026-05-08: 使用 TailwindCSS v4（CSS-first 配置方式）
- 2026-05-08: 使用 Zustand 而非 Redux/Context 做状态管理
- 2026-05-08: 使用 React Flow 做策略流程图编辑器
- 2026-05-17: 确定悟空AI风格设计语言：柔和灰背景、蓝色主色、10-14px 圆角、柔和阴影
- 2026-05-17: 优先完成低复杂度的错误处理任务，可立即提升用户体验

## Technical Notes
- Windows 环境下 curl 发送中文会乱码，前端 fetch 不受影响
- Vite 开发模式会自动递增端口（5173→5174→...），需注意代理配置
- React Flow 的 Edge 类型与自定义 StrategyEdge 不完全兼容，需手动转换 label 字段
- tsconfig.json 中 noUnusedLocals/noUnusedParameters 为 true，未使用变量会报错
- 新设计系统：背景色 #f5f7fa，主色 #165dff，圆角 10-14px，阴影 0 2px 8px rgba(0,0,0,0.04)

## Change Log
- 2026-05-08: 创建项目记忆文件
- 2026-05-17: 更新项目状态、完成项、任务列表、决策日志
