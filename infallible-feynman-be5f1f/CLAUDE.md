# 多智能体协作

## 概述
多智能体协作系统桌面应用，基于 React + TypeScript + Vite + Electron 构建。

## 技术栈
- React 18 + TypeScript
- Vite 构建工具
- Electron 桌面框架
- Vitest 测试框架

## 常用命令
- `npm run dev` — 启动 Web 开发服务器
- `npm run electron:dev` — 启动 Electron 桌面应用（开发模式）
- `npm run build` — 构建 Web 生产版本
- `npm run electron:build` — 打包 Windows 桌面安装包
- `npm test` — 运行测试
- `npm run lint` — 代码检查

## 项目结构
- `src/` — 源代码
  - `components/` — React 组件
  - `pages/` — 页面组件
  - `utils/` — 工具函数
- `electron/` — Electron 主进程
  - `main.ts` — 主进程入口
- `tests/` — 测试文件
- `docs/` — 文档
- `public/` — 静态资源
