# GodoMaster 发布检查清单

本清单用于 2.8.0 及后续版本。准备阶段不创建 tag、不发布 Release、不提交或推送；只有维护者明确执行发布时，才进行下方标记为“发布时”的步骤。每项都应保留命令、退出码、日志或截图作为证据，不能把“未运行”记为“通过”。

## 1. CI 与质量门禁

- [ ] 工作树只包含本版本允许的改动；审查完整 diff，并确认没有密钥、缓存、构建产物或本机绝对路径。
- [ ] GitHub Actions 的 `validate` 与 `mcp` job 在 Ubuntu、macOS、Windows 矩阵上全部通过；`shellcheck` job 在 Ubuntu 上通过。
- [ ] `node scripts/validate-skill.mjs` 通过：33 个路由参考、8 个生命周期阶段、链接、Logo、SemVer、版本矩阵、lockfile、README tag 与 CHANGELOG 当前版本均有效。
- [ ] `bash -n install.sh && bash -n tests/install.test.sh` 通过。
- [ ] `bash tests/install.test.sh` 的全部离线安装器回归检查通过。
- [ ] ShellCheck 对 `install.sh` 与 `tests/install.test.sh` 无新增告警。
- [ ] 在 `mcp/` 中使用 `npm ci`，随后 `npm run typecheck`、`npm run build`、`npm test` 全部通过。
- [ ] 测试明确覆盖工具成功/失败响应、稳定错误码、生命周期阶段筛选、任务路由、验收证据评估、计划预检、detect 安全边界、沙箱/override/未配置根策略、full/section 资源、静态检查分页/筛选/指纹、文档模板、canonical 索引生命周期、写入路径/扩展名/大小限制、哈希覆盖保护、批次回滚、dry-run、patch/rename/delete、资源依赖图/缺失引用/循环、固定 argv 验证与测试、进程状态/日志/停止、编辑器桥协议/安装/节点操作，以及固定 argv 启动与禁用门禁。
- [ ] 所有 Godot 代码示例均为 GDScript-oriented；生命周期文档明确区分非代码交付物。任何 Godot 引擎行为声明都附有实际验证版本，未验证的范围明确标注。

## 2. 版本与文档一致性

- [ ] `skill.json` 是 canonical 版本，且值符合 SemVer。
- [ ] `.claude-plugin/plugin.json` 与 `skill.json` 版本相同。
- [ ] `.claude-plugin/marketplace.json` 的 `metadata.version` 和每个插件条目版本都相同。
- [ ] `mcp/package.json`、`mcp/package-lock.json` 顶层 `version` 及 `packages[""].version` 都相同。
- [ ] 中文与英文 README 的固定 tag URL 和 `--ref` 示例均使用当前 `v<version>`；CLAUDE.md 的版本矩阵同步。
- [ ] `CHANGELOG.md` 当前发布标题为 `## [<version>] - YYYY-MM-DD`，日期正确，且 2.1.0 历史完整保留。
- [ ] `MIGRATION.md` 覆盖旧 npm 用户、插件更新、MCP 手动配置、沙箱/override 与回滚。
- [ ] 根 README 与 `mcp/README.md` 对生命周期阶段、工具、资源、测试命令、detect 安全边界和成功响应 schema 的描述一致。
- [ ] README 生命周期矩阵中的 reference ID 与 `lifecycle.json` 一致；专业建议限制、C# 与 console 边界、CI 验证范围均明确。
- [ ] `.mcp.json.example` 仅包含 canonical skill、可选项目根、可选 `GODOMASTER_GODOT_PATH` 与默认值为 `0` 的写入/引擎执行/编辑器桥/启动开关示例；仓库没有实际 `.mcp.json`，没有自动启用 MCP。
- [ ] `npm pack --dry-run` 的包内容只包含预期文件；发布包不包含 canonical skill 副本、测试、本机配置或缓存。

## 3. 安装与 packed 冒烟

- [ ] 在干净目录中执行固定 tag 的 Shell 安装，并用 `--check` 核对版本和 canonical 路径。
- [ ] 在独立干净目录中用插件市场安装流程验证 `godomaster@godomaster-skill`，确认版本为当前版本。
- [ ] 手动复制安装后，`SKILL.md` 路由恰好解析到 33 个参考文档，`lifecycle.json` 将每篇 reference 分配到一个阶段，没有重复技能源。
- [ ] 在 `mcp/` 执行 `npm pack`，使用 `npm pack --json` 返回的真实文件名，在隔离目录安装生成的 `.tgz`，不要直接从开发工作树运行。
- [ ] 对 packed 安装执行包内容 allowlist 与声明 bin 入口检查，确认 `dist/index.js`、模板和别名数据存在。
- [ ] 用 MCP 客户端连接 packed 服务器，完成 stdio 握手，并验证全部工具、资源与 prompt 列表。
- [ ] 对 packed 安装执行只读路由、知识搜索、reference full/section 读取、项目检测、静态检查分页、验收计划/预检、证据评估、代码生成和索引刷新冒烟；确认只读 fixture 没有被修改。
- [ ] 在写入开启的临时沙箱中验证 `godomaster_write_code` 创建/哈希覆盖/读回、`godomaster_edit_project_files` 的 patch/rename/delete 回滚、`godomaster_create_project` dry-run、`godomaster_launch_project` dry-run 与日志 job、`godomaster_get_process_status`/`read_process_log`/`stop_process`，以及未开启对应门禁时返回 `WRITES_DISABLED`、`ENGINE_EXECUTION_DISABLED` 或 `PROCESS_LAUNCH_DISABLED`；确认没有真实启动 Godot。
- [ ] 在引擎执行开启的临时项目中验证 `godomaster_validate_project` 的 import/script 固定参数、超时和错误输出，以及 `godomaster_run_tests` 的 GdUnit4/自定义入口；CI 不要求真实 Godot，可用注入 runner 验证。
- [ ] 验证 `godomaster_install_editor_bridge` 的 addon 安装、`project.godot` 启用、dry-run 与重复安装保护；用 fake TCP bridge 验证 `godomaster_editor_status`、scene tree、inspect、edit 和 UI 请求/响应，不依赖真实编辑器 UI。
- [ ] 验证成功工具结果包含 `schemaVersion: 1`、符合声明 output schema 的 `structuredContent`，以及等价 JSON 文本。
- [ ] 验证越界项目根、受保护路径、未配置根默认拒绝、显式 opt-in、禁用 override、写入/引擎执行/编辑器桥/启动默认禁用和精确 `=1` 开关的行为符合文档；失败结果返回 `isError: true` 与稳定 `error.code`，不伪装为成功。
- [ ] 验证模板或别名数据缺失/损坏时启动或刷新失败，且刷新失败继续提供上一份完整快照。
- [ ] 删除隔离目录与临时安装，确保开发工作树没有被测试改写。

## 4. Tag 与 Release notes（发布时）

- [ ] 待发布提交已审查并位于预期分支；所有 CI 检查在该提交上通过。
- [ ] 创建 annotated tag `v<version>`，核对 tag 指向的提交、`skill.json` 和 CHANGELOG 日期一致。
- [ ] 推送 tag 后，从该 tag 的干净克隆重新执行 Skill 校验和 packed MCP 冒烟，验证发布内容而非本地工作树。
- [ ] Release notes 使用 CHANGELOG 当前版本条目，突出新增写入/读文件/脚手架/启动工具、编辑器桥、默认只读与显式 opt-in 边界、packed smoke、迁移和已知限制。
- [ ] Release 页面链接到 `MIGRATION.md` 与 `RELEASE_CHECKLIST.md` 的固定 tag 版本。
- [ ] 不把“进程启动成功”描述为 Godot 验证通过；明确哪些引擎版本、渲染器和测试实际运行过。
- [ ] 发布后从插件市场和固定 tag 安装各做一次默认只读冒烟，并在临时沙箱中验证写入/启动 dry-run，记录结果。

## 5. 回滚预案

- [ ] 记录发布前最后已知可用的 tag/commit、插件版本、MCP lockfile 和客户端配置备份位置。
- [ ] 确认插件可回退到上一版本，Shell 安装可使用上一 tag 加 `--force` 重新安装。
- [ ] 确认 MCP 代码、构建产物和客户端配置能够一起回滚，并重新执行 `npm ci`、构建与测试。
- [ ] 确认 canonical 参考不会与回滚后的插件/技能副本混用；必要时按上一版本恢复整个 canonical 目录。
- [ ] 回滚后重启客户端，验证版本、路由、detect/资源可用性和默认只读边界。
- [ ] 若已发布版本存在安全问题，先禁用 MCP、撤销 `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`，并清除 `GODOMASTER_ENABLE_WRITES=1`、`GODOMASTER_ENABLE_ENGINE_EXECUTION=1`、`GODOMASTER_ENABLE_EDITOR_BRIDGE=1` 与 `GODOMASTER_ENABLE_PROCESS_LAUNCH=1`，再回滚并记录事件与影响范围。
