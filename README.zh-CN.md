[English](README.md) · 简体中文

# 任务看板（Orca 插件）

位于 Orca 右侧边栏的轻量级**本地 SQLite 任务看板**。按领域与状态创建、编辑、筛选并批注任务——完全离线，无任何外部服务或后台脚本。

## 预览

![预览](assets/preview.png)

## 主要特性

- **100% 本地 SQLite 存储：** 基于 Node 内置的 `node:sqlite`（`DatabaseSync`），首次运行时自动初始化 `tasks` 与 `notes` 数据表。
- **状态筛选与一键完成：** 支持 `Open`、`In progress`、`Waiting`、`Done` 与 `All` 筛选，每张卡片均提供一键勾选完成按钮。
- **自定义领域与搜索：** 按可配置的领域（area）筛选，并在标题与描述中即时搜索。
- **任务详情与备注：** 支持优先级、可选截止日期及逾期提示、行内编辑，以及按时间顺序记录任务备注。
- **无阻塞行内确认：** 删除任务或备注时直接在面板内确认，不弹出模态对话框。
- **跨平台：** 支持 Windows、macOS 与 Linux，自动适配 Orca 主题变量。
- **支持 9 种语言：** 自动检测系统语言，也支持手动指定（`en`、`zh-CN`、`es`、`ja`、`ko`、`pt-BR`、`de`、`fr`、`ru`）。

## 默认数据库位置

当 `dbPath` 留空时，数据库文件会自动创建在以下位置：

| 操作系统 | 默认路径 |
| :--- | :--- |
| Windows | `%APPDATA%\orca\plugins-data\tablero\tasks.db` |
| macOS | `~/Library/Application Support/orca/plugins-data/tablero/tasks.db` |
| Linux | `$XDG_CONFIG_HOME/orca/plugins-data/tablero/tasks.db`（回退 `~/.config/orca/plugins-data/tablero/tasks.db`） |

## 设置项

| 键名 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `dbPath` | 字符串 | `""` | 自定义 SQLite 文件绝对路径（支持 `~/`）。留空则按系统默认位置存储。 |
| `areas` | 字符串 | `"General,Frontend,Backend,Docs,Ops"` | 逗号分隔的任务领域列表，用于创建与筛选任务。 |
| `language` | 字符串 | `"auto"` | 界面语言（`auto`、`en`、`zh-CN`、`es`、`ja`、`ko`、`pt-BR`、`de`、`fr`、`ru`）。 |

## 环境要求

- Orca `>= 1.4.300`
- 支持 `node:sqlite`（`DatabaseSync`，Node 22.5+）的 Node.js 运行时。若不可用，面板会显示清晰提示而不会崩溃。

## 权限

- `settings:own` — 读取插件自身设置（`dbPath`、`areas`）。

## 安装

```sh
orca plugin install https://github.com/gomez5757/orca-plugin-tablero
```

本地验证：

```sh
node --check main.mjs
orca plugin validate .
```

## 许可证

MIT © 2026 gomez5757
