# koishi-plugin-sysinfo

[![npm](https://img.shields.io/npm/v/koishi-plugin-sysinfo)](https://www.npmjs.com/package/koishi-plugin-sysinfo)
[![Koishi](https://img.shields.io/badge/Koishi-4.15+-blue)](https://koishi.chat)

> 一键查看你的机器人宿主系统状态（CPU / 内存 / GPU），支持 QQ 原生 Markdown 渲染，并支持灵活的参数筛选和自定义文本配置。

## ✨ 功能亮点

- 🖥️ **系统概览**：操作系统版本、架构、运行时间
- 💻 **CPU 信息**：型号、物理/逻辑核心数、实时频率
- 🧠 **内存状态**：总量、已用量、使用率
- 🎮 **GPU 信息**：显卡型号、显存总量（支持手动修正）、实时占用（若驱动支持）
- 🔧 **参数筛选**：单独查看某一部分（`-s`、`-c`、`-r`、`-g`），支持组合（如 `-crg`）
- 📝 **原生 Markdown**：在 QQ 官方机器人中完美渲染，美观易读
- ⚙️ **高度可配置**：每个模块都可开关，标题可自定义，甚至能调整显存显示文本

## 📦 安装

```bash
yarn add koishi-plugin-sysinfo
# 或
npm install koishi-plugin-sysinfo