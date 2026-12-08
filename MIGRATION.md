# 迁移到 GodoMaster 2.8.0

本指南覆盖旧 npm 安装用户、Claude 插件用户，以及手动配置 MCP 的用户。2.8.0 的技能源仍然只有 `.claude/skills/godomaster/`；`mcp/` 是独立的 stdio 子包，默认保持只读，写入、引擎执行、编辑器桥与启动能力需要显式环境开关，且不会随插件市场安装自动启用。

升级前请备份客户端的插件/MCP 配置，并记录当前安装版本与路径。不要同时保留旧技能副本和新 canonical 副本，否则路由和版本证据可能不一致。

## 旧 npm 用户

旧版 npm 分发链已在 2.1.0 中移除。2.8.0 不提供根级 npm 技能包，也不恢复全局 CLI 或资产同步脚本。

1. 用 `npm ls -g --depth=0` 确认是否仍安装旧版 GodoMaster 包；若有，使用当初安装该包的包管理器卸载**列出的那个旧包**。不要猜测包名，也不要安装新的根级替代包。
2. 如果旧安装仍在 `~/.claude/skills/godomaster` 写入技能，先移动该目录备份，再选择下方一种官方渠道重新安装。
3. 从客户端删除已失效的旧 npm 包装器、同步任务或定时作业；保留项目自己的 `package.json` 不变。
4. 重新加载 Claude Code，确认 `/godomaster` 来自新安装目录，而不是旧 npm 缓存或另一份镜像。

## Claude 插件用户

在 Claude Code 中更新已注册的市场和插件：

```text
/plugin marketplace update godomaster-skill
/plugin update godomaster@godomaster-skill
```

随后执行 `/godomaster`，并确认插件详情中的版本为 `2.8.0`。如果客户端没有显示版本，检查 `.claude-plugin/plugin.json` 与市场缓存是否已刷新；必要时重新添加市场后再安装。

无法使用插件市场时，可固定到发布 tag 安装，或在本地已提交的仓库中手动复制 canonical 技能目录：

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0 --check
```

需要替换旧技能副本时，使用同一命令加上 `--force`，不要手工把发布文件同步到第二个目录。

## MCP 手动配置

插件更新**不会**安装、配置或启动 MCP。MCP 用户需要单独升级：

1. 进入仓库的 `mcp/`，运行 `npm ci` 和 `npm run build`，确保使用 lockfile 中的依赖。
2. 以根目录 `.mcp.json.example` 为模板，更新客户端自己的 MCP 配置；不要提交或启用仓库内的实际 `.mcp.json`。
3. 将 `args[0]` 和 `GODOMASTER_SKILL_ROOT` 改为本机绝对路径。`GODOMASTER_SKILL_ROOT` 必须指向包含 `SKILL.md`、`lifecycle.json` 与 `references/` 的 canonical 目录。
4. 如需显式指定 Godot 可执行文件，可设置可选的 `GODOMASTER_GODOT_PATH`。它必须是项目外常规文件的绝对路径；探测仅使用固定 `--version` 参数，不启动编辑器或加载项目；引擎执行和启动也使用该路径。省略时不进行 PATH 搜索，也不启动进程。
5. 重启 MCP 客户端或服务器进程，使新构建生效。canonical 参考、模板或别名变化后，调用 `godomaster_refresh_index` 原子刷新内存快照；刷新前 catalog 会报告 `freshness.stale: true`，所有工具继续使用一致的旧快照。
6. 检查客户端是否看到 `godomaster://lifecycle` resource、33 篇 reference、生命周期阶段筛选、代码与 Markdown 文档模板、验收 `not_applicable` 证据，以及新增的 `godomaster_read_project_file`、`godomaster_create_project`、`godomaster_write_code`、`godomaster_edit_project_files`、`godomaster_validate_project`、`godomaster_run_tests`、`godomaster_inspect_resource_graph`、`godomaster_launch_project`、进程管理工具和 `godomaster_editor_*` 编辑器桥工具；所有成功工具响应包含 `schemaVersion: 1`，失败响应包含稳定 `error.code`。

### 沙箱与 override

- 建议设置 `GODOMASTER_PROJECT_ROOT`，将它作为默认项目根目录以及读取、写入、引擎执行和启动的沙箱边界。
- 未配置项目根时，显式 `projectRoot` 默认被拒绝；只有确实需要未配置边界模式时，才设置 `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`。写入、引擎执行和启动开关不能绕过项目根要求。
- 默认情况下，工具显式传入的 `projectRoot` 必须位于已配置边界内；越界路径、受保护路径、符号链接和二进制扫描会被拒绝或跳过。Windows UNC/device namespace 根路径始终拒绝。
- 只有确实需要检查边界外项目时，才设置 `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`。这是显式授权，不是升级的必需步骤。
- 沙箱不是代码隔离层。MCP 仍可能读取边界内允许的文本文件；启用写入后可替换、补丁、重命名或删除允许的文本/代码文件；启用引擎执行或启动后会运行真实 Godot，Godot 可能执行项目代码并写入 `.godot/` 或用户数据。只应把可信项目和可信 Godot 可执行文件暴露给客户端。
- 如果不再需要越界、写入、引擎执行或启动能力，删除对应配置并重启服务器。静态检查、资源图、写入、验证、测试和启动都不是验收验证。

### 写入、引擎执行与启动开关

- 写入默认关闭。只有设置 `GODOMASTER_ENABLE_WRITES=1` 后，`godomaster_create_project`、`godomaster_write_code` 与 `godomaster_edit_project_files` 才可用。
- 引擎执行默认关闭。只有设置 `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` 后，`godomaster_validate_project` 与 `godomaster_run_tests` 才可用；同时必须设置 `GODOMASTER_GODOT_PATH`。
- 启动默认关闭。只有设置 `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` 后，`godomaster_launch_project` 才可用；同时必须设置 `GODOMASTER_GODOT_PATH`。
- 写入工具仅允许项目沙箱内的特定文本/代码扩展名；覆盖、patch、rename、delete 必须提供匹配的 `expectedSha256`；单文件 512 KiB、单批 20 个文件/2 MiB，任一批次失败会回滚。
- 引擎执行与启动只接受 `GODOMASTER_GODOT_PATH` 的绝对常规文件，拒绝项目内可执行文件与 Windows 脚本包装器，不搜索 PATH、不接受任意参数、不使用 shell。验证/测试使用固定 argv 模板与有界输出。
- `godomaster_launch_project` 会创建 job ID 并捕获 stdout/stderr；`godomaster_get_process_status`、`godomaster_read_process_log`、`godomaster_stop_process` 只能操作当前 MCP 进程创建的 job。
- 编辑器桥默认关闭。设置 `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` 后，先用 `godomaster_install_editor_bridge` 安装并启用 bundled addon，再重启 Godot 编辑器；MCP 与编辑器需使用相同的 loopback 端口和可选 token。
- 四个开关都只接受字符串 `1`；`true`、`yes` 等其他值视为关闭。

### 编辑器桥

- `godomaster_install_editor_bridge` 需要写入开关；它写入 `addons/godomaster_editor/` 并更新 `project.godot` 的 `[editor_plugins]`。
- 默认 bridge 监听 `127.0.0.1:9876`。可通过 `GODOMASTER_EDITOR_BRIDGE_HOST`、`GODOMASTER_EDITOR_BRIDGE_PORT` 和 `GODOMASTER_EDITOR_BRIDGE_TOKEN` 调整；host 只允许 loopback。
- `godomaster_editor_status`、`scene_tree`、`inspect_node` 读取当前打开的编辑器场景；`editor_edit_node` 和 `editor_ui` 通过 Godot undo/redo 修改编辑器状态。
- 编辑器桥关闭或未运行时，编辑器工具返回稳定错误或 `connected:false`，不会伪造编辑器状态。它不是通用 GDScript 执行通道，也不是远程网络服务。

## 验证与回滚

升级后先运行技能校验，再运行 MCP 类型检查、构建和测试：

```bash
node scripts/validate-skill.mjs
cd mcp
npm run check
```

然后从客户端发起只读知识查询和项目检查，确认成功响应符合 schema，且默认没有项目文件写入或 Godot 项目进程被启动。需要验证新增能力时，使用临时项目执行 `dryRun`，或显式开启对应开关并确认沙箱、哈希保护和回滚行为。遇到问题时：

1. 停止 MCP 客户端，恢复升级前备份的客户端配置。
2. 将插件或手动技能安装回退到上一已发布版本；2.2.0 是首个包含 MCP 的版本。更早版本没有 MCP，回滚意味着删除或禁用 MCP 配置。
3. MCP 代码和配置必须一起回滚到 2.2.0 或后续已发布版本，再运行 `npm ci`、`npm run build` 和 `npm run check`。不要混用 2.8.0 文档契约与旧构建产物。
4. 重启客户端，重新验证版本、工具/资源列表和默认只读行为。记录失败命令、退出码与日志，作为后续升级的回归证据。

2.8.0 的准备过程不创建 tag 或 Release；只有在维护者完成 [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) 后，固定 tag 的安装与回滚地址才可用。
