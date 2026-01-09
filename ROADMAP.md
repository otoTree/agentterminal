# XTerminal 开发路线图 (Roadmap)

本项目将基于 Tauri + React + Typescript 架构，分阶段实现 XTerminal 的核心功能。

## 第一阶段：核心终端基础 (Foundation)
**目标**：实现一个可用的本地终端。
- [x] **环境搭建**: 安装 `xterm.js` 及其插件，配置 Rust 端的 PTY (Pseudo-terminal) 支持。
- [x] **PTY 桥接**: 在 Rust 后端实现 PTY 进程管理，通过 Tauri Command 与前端通信。
- [x] **基础 UI**: 搭建主窗口布局，集成 `xterm.js` 渲染引擎。
- [x] **自适应布局**: 实现终端窗口随窗口大小自动调整。

## 第二阶段：UI/UX 增强 (Enhanced Experience)
**目标**：提升终端的可用性和美观度。
- [x] **多标签管理 (Tabs)**: 实现多标签页切换 and 管理。
- [x] **主题系统**: 支持切换配色方案、背景透明度、毛玻璃效果。
- [x] **状态栏**: 显示当前路径、Git 分支、系统资源占用等。

## 第三阶段：远程连接 (Remote Connectivity)
**目标**：支持 SSH 和文件管理。
- [x] **SSH 客户端**: 基于 Rust 的 `ssh2` 实现远程连接。
- [x] **连接管理器**: 可视化管理服务器配置（主机、端口、密钥等）。
- [x] **SFTP 浏览器**: 实现可视化文件列表、基本文件操作。

## 第四阶段：智能与效率 (Intelligence & Productivity)
**目标**：集成 AI 和高级命令管理。
- [ ] **命令块 (Command Blocks)**: 优化终端输出展示，支持块操作。
- [ ] **AI 助手集成**: 接入 OpenAI/Claude API，实现命令生成和解释。
- [ ] **命令历史增强**: 支持模糊搜索和常用命令收藏。

## 第五阶段：同步与扩展 (Sync & Extensions)
**目标**：完善生态和多端体验。
- [ ] **配置同步**: 实现云端同步连接配置和主题。
- [ ] **插件系统**: 开放简单的插件 API，支持社区扩展。

---
### 当前技术栈准备：
- **Frontend**: React, Tailwind CSS, Shadcn UI, xterm.js
- **Backend**: Tauri (Rust), `portable-pty` (用于本地 PTY), `ssh2-rs` (用于远程连接)
