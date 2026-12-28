# Task Board for Orca

[English](README.md) · [简体中文](README.zh-CN.md)

A lightweight **local SQLite task board** in Orca's right sidebar. Create, edit, filter, and annotate tasks by area and status — completely offline, with no external services or background scripts.

![Keep your tasks next to your agents, stored locally and offline.](assets/cover.png)

**Keep your tasks next to your agents, stored locally and offline.**

## Preview

![Task Board for Orca preview](assets/preview.png)

## Features

- **100% local SQLite storage** via Node's built-in `node:sqlite` (`DatabaseSync`) — schema auto-initializes on first run (`tasks` and `notes` tables).
- **Status filtering & quick toggle**: `Open`, `In progress`, `Waiting`, `Done`, and `All`, plus a one-click checkmark on every card.
- **Custom areas & search**: filter by configurable areas and search across titles and descriptions.
- **Task details & notes**: priority levels, optional due dates with overdue indicators, inline editing, and chronological notes per task.
- **Non-blocking inline confirmations**: delete tasks and notes directly inside the panel without modal popups.
- **Cross-platform**: works on Windows, macOS, and Linux, adapting to Orca's theme variables.
- **9 languages**: automatic locale detection with manual override (`en`, `zh-CN`, `es`, `ja`, `ko`, `pt-BR`, `de`, `fr`, `ru`).

## Default database location

When `dbPath` is left empty, the database file is created automatically at:

| OS | Default path |
| :--- | :--- |
| Windows | `%APPDATA%\orca\plugins-data\tablero\tasks.db` |
| macOS | `~/Library/Application Support/orca/plugins-data/tablero/tasks.db` |
| Linux | `$XDG_CONFIG_HOME/orca/plugins-data/tablero/tasks.db` (fallback `~/.config/orca/plugins-data/tablero/tasks.db`) |

## Settings

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `dbPath` | string | `""` | Custom absolute path to the SQLite file (supports `~/`). Leave empty for automatic per-OS storage. |
| `areas` | string | `"General,Frontend,Backend,Docs,Ops"` | Comma-separated list of task areas used for creation and filtering. |
| `language` | string | `"auto"` | Interface language (`auto`, `en`, `zh-CN`, `es`, `ja`, `ko`, `pt-BR`, `de`, `fr`, `ru`). |

## Requirements

- Orca `>= 1.4.300`
- Node.js runtime with `node:sqlite` (`DatabaseSync`, Node 22.5+). If unavailable, the panel displays a clear message without crashing.

## Capabilities

- `settings:own` — reads the plugin's own settings (`dbPath`, `areas`).

## Install

```sh
orca plugin install https://github.com/gomez5757/orca-plugin-tablero
```

Or validate locally:

```sh
node --check main.mjs
orca plugin validate .
```

## Resumen en español

Tablero de tareas local en **SQLite** para la barra lateral derecha de **Orca**. Permite crear, editar, filtrar por estado (`Open`, `In progress`, `Waiting`, `Done`) y área, buscar y añadir o borrar notas por tarea, con confirmaciones integradas en el propio panel. Todo se guarda en local en un archivo `tasks.db` que se crea automáticamente en la primera ejecución (Windows, macOS y Linux), sin servicios externos ni scripts adicionales.

## License

MIT © 2026 gomez5757
