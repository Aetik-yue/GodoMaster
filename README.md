# GodoMaster

<p align="center">
  <img src="icon.png" width="128" height="128" alt="GodoMaster"><br>
  <img src="https://img.shields.io/github/stars/aetik-yue/GodoMaster?style=flat-square&label=stars" alt="Stars">
  <img src="https://github.com/Aetik-yue/GodoMaster/actions/workflows/ci.yml/badge.svg" alt="CI">
</p>

[**English**](README.en.md) | **简体中文**

面向独立游戏全生命周期的 Claude Code 技能包：从概念、设计、原型、制作管理，到 Godot 4.3–4.6 工程实现、QA、发布、上线运营与合规治理。当前包含 **33 references（33 篇 reference）**；[lifecycle.json](.claude/skills/godomaster/lifecycle.json) 是阶段映射的 canonical 源，SKILL 与 README 中的阶段表是供人阅读的摘要，应与它同步维护。

> 引擎行为以实际验证版本为准；商业、营销、法律与财务内容是一般工作流指导，不替代实时市场研究或专业意见。

## 生命周期覆盖

| 阶段 | 主要问题 | References | 交付物 / 退出证据 |
|------|----------|------------|-------------------|
| **Foundation** 基础 | 上下文、版本和验证边界是否清楚？ | 00–02 | 可复现项目上下文与验收边界 |
| **Concept** 概念 | 这个游戏值得做且可行吗？ | 22 | 概念简报、范围契约、go/revise/pivot/stop |
| **Design** 设计 | 核心循环是否被理解并验证？ | 23–24 | GDD、原型报告、垂直切片退出标准 |
| **Production** 制作 | 团队能否按范围完成？ | 25–28 | 里程碑计划、资产/UX/内容管线与评审记录 |
| **Implementation** 实现 | Godot 改动是否正确且受支持？ | 03–11, 13–16, 18–21 | 最小一致改动与解析/测试/运行/视觉证据 |
| **Release** 发布 | 候选版本能否安全上线？ | 12, 17, 29–30 | QA 证据、RC、go/no-go、商店与发布 runbook |
| **Live** 运营 | 上线后能否安全运营和迭代？ | 31 | 遥测、事件节奏、事故响应、补丁与复盘 |
| **Governance** 治理 | 权利、隐私和平台义务是否被跟踪？ | 32 | 权利/合规登记与待升级事项 |

## 技术领域

| 领域 | 覆盖范围 |
|------|----------|
| **项目配置** | 渲染器、目录结构、.gitignore、自动加载、输入映射 |
| **编辑器** | 快捷键、面板、调试器、性能监视器、远程场景树 |
| **GDScript** | 类型系统、@export、信号、移动模式、状态机、对象池 |
| **节点与场景** | 常用节点参考、场景组合、生命周期、组件模式 |
| **2D / 3D** | 精灵、TileMapLayer、视差、光照、模型、PBR、环境、导航 |
| **物理与动画** | 碰撞层、Hitbox/Hurtbox、射线、刚体、Tween、AnimationTree |
| **UI / 输入 / 音频** | Control、主题、对话、重映射、手柄、触屏、总线、空间音频 |
| **导出与性能** | Windows/macOS/Linux/Web/Android/iOS、CI/CD、性能预算与优化 |
| **数据与网络** | 存档迁移、JSON、Resource、ENet、RPC、大厅、客户端预测 |
| **架构与资产** | 自定义 Resource、@tool、GDExtension、导入插件、Addon |
| **测试与本地化** | GdUnit4、场景/集成测试、.po/.csv、复数、RTL、伪本地化 |
| **AI 行为** | 状态机、行为树、效用 AI、NavigationAgent、LimboAI |

## 安装方式

仓库内唯一技能源是 `.claude/skills/godomaster/`。插件市场、Shell 安装器和手动安装都消费这一份源，不再维护第二份发布副本。

### Claude 插件市场（推荐）

在 Claude Code 中依次执行：

```text
/plugin marketplace add Aetik-yue/GodoMaster
/plugin install godomaster@godomaster-skill
```

第一条命令注册本仓库的市场，第二条命令安装 `godomaster` 插件。

### Shell 安装（固定 tag 或 commit）

固定到当前发布 tag：

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0
```

固定到完整 commit SHA：

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref <full-commit-sha>
```

安装器参数：

- `--check`：检查当前安装并输出版本与路径，不修改文件。
- `--force`：强制替换已有安装。
- `--ref <tag-or-commit>`：从指定 tag 或完整 commit SHA 获取技能源，用于可复现安装。

从本地仓库直接运行时，技能文件必须已提交；若有未提交修改，请先提交/暂存，或使用 `--ref` 安装某个已提交版本。

示例：

```bash
# 只检查固定 tag 的安装状态
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0 --check

# 强制重新安装固定 tag
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0 --force
```

### 手动复制

在仓库根目录执行：

```bash
mkdir -p "$HOME/.claude/skills"
cp -R .claude/skills/godomaster "$HOME/.claude/skills/"
```

目标结构应包含 33 篇 reference（`00`–`32`）和生命周期清单：

```text
~/.claude/skills/
└── godomaster/
    ├── SKILL.md              # 主入口（阶段 + 路由）
    ├── lifecycle.json        # 8 个生命周期阶段与 reference 映射
    └── references/           # 33 个详细参考文档
        ├── 00-workflow-and-versioning.md
        ├── 01-godot-project-setup.md
        ├── ...
        ├── 21-godot-asset-pipeline.md
        ├── 22-game-concept-preproduction.md
        ├── 23-game-design-balance.md
        ├── 24-prototyping-vertical-slices.md
        ├── 25-production-management-scope.md
        ├── 26-art-audio-narrative-production.md
        ├── 27-ux-accessibility.md
        ├── 28-content-pipelines-data-validation.md
        ├── 29-qa-release-readiness.md
        ├── 30-launch-storefront-marketing-community.md
        ├── 31-live-ops-analytics-monetization.md
        └── 32-legal-rights-compliance.md
```

## 使用方式

输入 `/godomaster` 调用主技能，或在对话中提及 Godot 相关关键词自动加载对应参考：

| 你说 | 自动加载 |
|------|----------|
| "验证这个游戏概念是否值得做" | 概念与立项 |
| "帮我把范围砍到能完成的 MVP" | 制作管理与范围 |
| "设计核心循环和难度曲线" | 游戏设计与平衡 |
| "规划一个可玩的垂直切片" | 原型与垂直切片 |
| "检查 UI 的可访问性" | UX 与无障碍 |
| "准备 Steam 商店页和发售计划" | 发布、商店与营销 |
| "设计上线后的遥测和活动节奏" | 上线运营 |
| "整理第三方素材和隐私风险" | 权利与合规 |
| "新建一个 Godot 项目" | 项目配置 |
| "写一个角色移动脚本" | GDScript + 物理 |
| "做一个溶解着色器" | 着色器 |
| "实现存档功能" | 文件读写 |
| "优化 DrawCall" | 性能优化 |
| "怎么做多人联机" | 网络联机 |

## Agent 集成（可选）

如果你在使用 `godot-master` 等 Godot 相关的 Agent，可以让 Agent 也能调用技能包的知识库。编辑 Agent 的配置文件（如 `~/.claude/agents/godot-master.md`），在「知识范围」段落前添加：

```markdown
## 知识库

当需要查阅详细技术参考时，读取以下 GodoMaster 技能包文件：

- **主入口**：`~/.claude/skills/godomaster/SKILL.md`（路由索引 + 快速参考）
- **参考文档目录**：`~/.claude/skills/godomaster/references/`，共 33 个模块（00–32）
- **生命周期清单**：`~/.claude/skills/godomaster/lifecycle.json`，定义 8 个阶段与 reference 映射

| 文件 | 内容 |
|------|------|
| `00-workflow-and-versioning.md` | 版本门禁、执行边界、验收流程 |
| `01-godot-project-setup.md` | 项目配置、渲染器、目录结构、自动加载 |
| `02-godot-editor-mastery.md` | 编辑器快捷键、面板、调试工具 |
| `03-gdscript-pro.md` | GDScript 类型系统、信号、状态机、对象池 |
| `04-godot-nodes-scenes.md` | 节点参考、场景组合、生命周期、组件模式 |
| `05-godot-2d-fundamentals.md` | 精灵、TileMap、视差、2D 光照、相机 |
| `06-godot-3d-fundamentals.md` | 模型导入、PBR 材质、灯光、环境、导航 |
| `07-godot-physics.md` | 碰撞层、受击箱、射线检测、刚体、关节 |
| `08-godot-animation.md` | AnimationPlayer、Tween、AnimationTree |
| `09-godot-ui-design.md` | Control 节点、布局、锚点、主题、对话系统 |
| `10-godot-audio.md` | 音频总线、音效池、空间音频、动态音乐 |
| `11-godot-input-system.md` | Input Map、手柄、触屏、按键重映射 |
| `12-godot-export-deploy.md` | 导出预设、CI/CD、Steam/itch.io |
| `13-godot-performance.md` | 性能分析、DrawCall、MultiMesh、对象池 |
| `14-godot-file-io.md` | 存档系统、JSON、ConfigFile、加密 |
| `15-godot-shaders.md` | 画布着色器、空间着色器、后处理 |
| `16-godot-networking.md` | ENet、RPC、同步器、大厅、客户端预测 |
| `17-godot-testing.md` | GdUnit4、单元与集成测试、PlayGodot 自动化、CI/CD |
| `18-godot-architecture-tooling.md` | 自定义 Resource、@tool 脚本、GDExtension、EditorPlugin、EditorScript |
| `19-godot-localization.md` | 本地化、tr()、TranslationServer、复数规则、伪本地化 |
| `20-godot-ai-behavior.md` | 状态机、行为树、效用 AI、导航 AI、LimboAI |
| `21-godot-asset-pipeline.md` | ResourceImporter、EditorImportPlugin、Addon 生态 |
| `22-game-concept-preproduction.md` | 受众、卖点、可行性、范围、风险与立项决策 |
| `23-game-design-balance.md` | 核心循环、规则、进展、经济、难度与调参 |
| `24-prototyping-vertical-slices.md` | 原型假设、玩测、垂直切片与生产化 |
| `25-production-management-scope.md` | 里程碑、backlog、估算、风险与变更控制 |
| `26-art-audio-narrative-production.md` | 美术/音频/叙事方向、规格、外包与交接 |
| `27-ux-accessibility.md` | 玩家旅程、引导、可用性与无障碍审计 |
| `28-content-pipelines-data-validation.md` | 内容 schema、稳定 ID、lint 与本地化同步 |
| `29-qa-release-readiness.md` | QA 策略、设备矩阵、RC 与 go/no-go |
| `30-launch-storefront-marketing-community.md` | 商店页、愿望单、媒体、社区与发布 runbook |
| `31-live-ops-analytics-monetization.md` | 遥测、漏斗、活动、事故与商业化运营 |
| `32-legal-rights-compliance.md` | IP、许可、隐私、分级、平台政策与税务检查点 |
```

配置完成后，Agent 在回答 Godot 问题时会自动查阅这些参考文档，与 Skill 共用同一套知识库。

## MCP 集成（可选，默认只读；写入、引擎执行、编辑器桥与启动需显式开启）

仓库提供独立的 `mcp/` 子包，通过 stdio 向 MCP 客户端暴露 GodoMaster 知识库。默认配置下服务保持只读：不写入项目文件、不运行测试、不导入资源，也不启动 Godot 编辑器或游戏。`detect` 在显式配置 Godot 路径时，最多以固定 `--version` 参数做受限版本探测，不加载项目。

需要受控写入、引擎执行、编辑器桥或启动时，必须同时满足显式开关与项目沙箱配置：

- `GODOMASTER_ENABLE_WRITES=1`：启用 `godomaster_create_project`、`godomaster_write_code` 和 `godomaster_edit_project_files`。写入仅限项目根内允许的文本/代码扩展名，带路径保护、单文件/批次大小限制、哈希覆盖保护和批次回滚；支持 `dryRun`。
- `GODOMASTER_ENABLE_ENGINE_EXECUTION=1`：启用 `godomaster_validate_project` 与 `godomaster_run_tests`。只使用 `GODOMASTER_GODOT_PATH` 的绝对可执行文件；验证是固定参数的 headless import 或单脚本解析，测试是 GdUnit4 或项目自定义入口的固定调用。会执行项目代码并可能写入 `.godot/`。
- `GODOMASTER_ENABLE_EDITOR_BRIDGE=1`：启用 Godot 编辑器桥。先用 `godomaster_install_editor_bridge` 安装 `addons/godomaster_editor`，重启编辑器后可读取/修改当前场景树、节点和 Inspector 属性，以及打开/保存/选择/播放场景。默认只监听 loopback，可设置端口与 token。
- `GODOMASTER_ENABLE_PROCESS_LAUNCH=1`：启用 `godomaster_launch_project`，使用 `GODOMASTER_GODOT_PATH` 指向的绝对可执行文件，固定 argv 为 `--path <project> [--editor]`。启动后的任务可通过 `godomaster_get_process_status`、`godomaster_read_process_log` 和 `godomaster_stop_process` 管理。
- 四个开关都要求配置 `GODOMASTER_PROJECT_ROOT` 或 `CLAUDE_PROJECT_DIR`；未配置时服务启动即失败，避免无边界写入、执行、编辑器操作或启动。

插件市场安装不会自动安装、配置或启用此 MCP；需要用户手动配置客户端。

### 选择接入模式

| 模式 | 需要的配置 | 可用能力 |
|------|------------|----------|
| **知识库模式** | 只设置 `GODOMASTER_SKILL_ROOT` | 目录、任务路由、知识搜索、参考阅读、版本门禁、模板和验收规划 |
| **项目只读模式** | 再设置 `GODOMASTER_PROJECT_ROOT` | 在知识库能力上增加项目文件读取、上下文检测、静态预检、资源依赖图和进程状态查询，仍不写入或启动 Godot |
| **项目写入模式** | 再设置 `GODOMASTER_ENABLE_WRITES=1` | 增加受控代码写入、补丁/重命名/删除和最小 Godot 项目脚手架，全部操作限制在项目沙箱内 |
| **引擎执行模式** | 再设置 `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` 与 `GODOMASTER_GODOT_PATH` | 增加 headless 项目验证和 GdUnit4/自定义测试运行 |
| **编辑器桥模式** | 再设置 `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` | 增加当前编辑场景树、节点、Inspector 属性与基础编辑器 UI 操作 |
| **项目启动模式** | 再设置 `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` 与 `GODOMASTER_GODOT_PATH` | 增加 editor/game 启动、PID/日志查询和停止；仅固定 argv，不提供任意命令执行 |

只在需要检查或修改具体 Godot 项目时配置项目根；不配置项目根时，知识检索与路由仍可正常使用。

### 构建与配置

要求 Node.js 22 或更高版本。从仓库根目录执行：

```bash
cd mcp
npm ci
npm run build
```

以 [.mcp.json.example](.mcp.json.example) 为模板，将 `mcpServers.godomaster` 合并到所用客户端的 MCP 配置中，并把示例路径替换为本机绝对路径：

- `command` 使用 `node`；
- `args[0]` 指向绝对路径 `.../GodoMaster/mcp/dist/index.js`；
- `env.GODOMASTER_SKILL_ROOT` 指向 canonical skill 目录 `.../GodoMaster/.claude/skills/godomaster`，其中包含 `SKILL.md`、`lifecycle.json` 与 `references/`。
- 可选 `env.GODOMASTER_GODOT_PATH` 显式指定 Godot 可执行文件的绝对路径；示例使用占位路径，不需要时请删除该键。路径必须解析为项目外的常规文件；探测仅使用固定 `--version` 参数，不加载项目；引擎执行和启动也使用该路径。
- 可选 `env.GODOMASTER_PROJECT_ROOT` 固定默认项目根目录，并作为所有读取、写入、引擎执行、编辑器桥和启动的沙箱边界；显式 `projectRoot` 默认不得越界。
- 未配置项目根时，显式 `projectRoot` 默认被拒绝；只有确需未配置边界模式时才设置 `env.GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`。写入、引擎执行、编辑器桥和启动开关不能绕过项目根要求。
- 如需允许越界，必须显式设置 `env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`，默认关闭。
- 写入默认关闭。确认需要时设置 `env.GODOMASTER_ENABLE_WRITES=1`；引擎执行默认关闭，确认需要时设置 `env.GODOMASTER_ENABLE_ENGINE_EXECUTION=1`；编辑器桥默认关闭，确认需要时设置 `env.GODOMASTER_ENABLE_EDITOR_BRIDGE=1`；启动默认关闭，确认需要时设置 `env.GODOMASTER_ENABLE_PROCESS_LAUNCH=1`。服务不会因为配置了 Godot 路径或项目根而自动启用它们。
- 编辑器桥默认监听 `env.GODOMASTER_EDITOR_BRIDGE_HOST=127.0.0.1` 和 `env.GODOMASTER_EDITOR_BRIDGE_PORT=9876`；host 只允许 loopback。可选 `env.GODOMASTER_EDITOR_BRIDGE_TOKEN` 必须与 Godot 编辑器进程环境中的值一致。

仓库不提供实际的 `.mcp.json`，也不会自动启用 MCP。完整配置、安全边界与排障说明见 [mcp/README.md](mcp/README.md)。

### 典型使用流程

1. `godomaster_route_task`：输入任务和可选的 `lifecycleStage`，得到应读的 reference、相关路由和验收建议。
2. `godomaster_get_reference`：用 `overview` 或 `checklist` 按需读取，避免一次拉取全文。
3. `godomaster_generate_code`：需要起手代码或文档时，获取带 canonical 来源与约束的模板。
4. `godomaster_inspect_project_static` 与 `godomaster_inspect_resource_graph`：做静态预检和场景/资源依赖检查；没有配置项目根时跳过。
5. `godomaster_read_project_file`：读取准备修改的项目文本，取得 `sourceContentHash`。
6. `godomaster_write_code` 或 `godomaster_edit_project_files`：开启写入后，以 `expectedSha256` 覆盖/补丁/重命名/删除文件，或先 `dryRun` 预览；`godomaster_create_project` 可在空目录中生成最小 Godot 4.3–4.6 项目。
7. `godomaster_install_editor_bridge`：安装并启用编辑器桥 addon；重启 Godot 编辑器后设置 `GODOMASTER_ENABLE_EDITOR_BRIDGE=1`，再用 `godomaster_editor_status`、`godomaster_editor_scene_tree`、`godomaster_editor_inspect_node`、`godomaster_editor_edit_node` 和 `godomaster_editor_ui` 操作当前编辑器场景。
8. `godomaster_validate_project`：开启引擎执行后，用固定参数做 headless import 或单脚本解析检查，读取退出码与输出。
9. `godomaster_run_tests`：用 GdUnit4 或自定义入口运行测试；退出码和原始 stdout/stderr 是唯一证据，MCP 不解释为必然通过。
10. `godomaster_plan_acceptance`：生成阶段化验收清单。解析、测试、运行、导出和视觉验证仍在 Godot 或 CI 中实际执行。
11. `godomaster_evaluate_acceptance`：把真实证据交回 MCP，得到 passed、failed、not run、blocked 分类报告。

写入成功只代表文件按预期落盘，不代表 Godot 已解析或运行成功。`godomaster_validate_project` 的 exit 0 表示固定 headless 检查没有失败，仍不等于运行时、场景、测试或导出验证。`godomaster_launch_project` 只确认进程已启动并返回 job ID；Godot 可能执行项目内的 `@tool` 脚本、插件和游戏代码，并自行写入 `.godot/` 或用户数据。`godomaster_get_process_status`、`godomaster_read_process_log` 和 `godomaster_stop_process` 只管理当前 MCP 进程创建的 job。编辑器桥工具操作的是当前打开的编辑器场景，不会自动保存；需要持久化时显式调用 `godomaster_editor_ui` 的 `save_scene`。

### MCP 工具

| 工具 | 作用 |
|------|------|
| `godomaster_catalog` | 按阶段/领域列出参考、路由、能力、模板与索引统计 |
| `godomaster_route_task` | 按任务和生命周期阶段排序 canonical 路由，并给出验收计划建议 |
| `godomaster_search_knowledge` | 在 canonical 参考中做确定性关键词搜索 |
| `godomaster_get_reference` | 读取参考概览、章节、清单或全文 |
| `godomaster_get_version_info` | 查询版本、Godot 版本门禁与验证证据 |
| `godomaster_detect_godot` | 只读检测项目配置与版本上下文，不启动 Godot 项目 |
| `godomaster_inspect_project_static` | 对 Godot 项目执行只读静态检查 |
| `godomaster_inspect_resource_graph` | 解析 `.tscn`、`.tres`、`.gd` 的依赖图、缺失引用和循环 |
| `godomaster_read_project_file` | 读取项目内 UTF-8 文本，支持行分页、截断与 SHA-256 |
| `godomaster_plan_acceptance` | 基于 canonical 清单生成验收计划，可附项目静态预检 |
| `godomaster_evaluate_acceptance` | 评估用户提供的验收证据，不执行命令或 Godot |
| `godomaster_generate_code` | 返回带来源与约束的代码或 Markdown 文档模板，不写文件 |
| `godomaster_create_project` | 在项目沙箱内的空目录生成最小 Godot 项目脚手架（需写入开关） |
| `godomaster_write_code` | 批量创建/覆盖允许的代码和文本文件，支持哈希保护、回滚与 dry-run（需写入开关） |
| `godomaster_edit_project_files` | 事务式 write/patch/rename/delete 文件操作，需哈希保护（需写入开关） |
| `godomaster_install_editor_bridge` | 将 bundled Godot 编辑器桥 addon 写入项目并启用（需写入开关） |
| `godomaster_editor_status` | 查询编辑器桥连接、版本、当前场景、选择与播放状态 |
| `godomaster_editor_scene_tree` | 读取当前编辑器的场景树层级、节点类型和路径 |
| `godomaster_editor_inspect_node` | 读取节点的 Inspector 可见属性与序列化值 |
| `godomaster_editor_edit_node` | 通过编辑器 undo/redo 创建、删除、重命名、重设父级、复制节点或设置属性 |
| `godomaster_editor_ui` | 打开场景、选中节点、保存场景或请求播放/停止 |
| `godomaster_validate_project` | 固定参数 headless import 或单脚本解析检查（需引擎执行开关） |
| `godomaster_run_tests` | 固定参数运行 GdUnit4 或自定义测试入口（需引擎执行开关） |
| `godomaster_launch_project` | 以固定 argv 启动配置的 Godot editor/game，并返回 job ID（需启动开关） |
| `godomaster_get_process_status` | 查询当前 MCP 创建的 Godot 任务、PID、状态和日志大小 |
| `godomaster_read_process_log` | 分页读取 MCP 启动任务的 stdout/stderr 日志 |
| `godomaster_stop_process` | 停止当前 MCP 创建的任务，仅接受 job ID |
| `godomaster_refresh_index` | 原子刷新内存中的 canonical 索引，不写文件 |

MCP 提供 lifecycle、catalog、version、version-gates、reference、full-reference、section-reference、checklist resources，以及 intake、implement-with-evidence、review-change、acceptance-report prompts。`godomaster_catalog` 和 `godomaster_route_task` 支持 `lifecycleStage` 筛选；`godomaster_get_reference` 支持 `overview`、`checklist`、`section`、`full`；静态检查支持 `offset`、`limit`、状态/规则/文件/置信度筛选，并通过 `nextOffset` 与 `resultFingerprint` 支持继续读取和页间一致性检查。所有成功工具响应承诺包含 `schemaVersion: 1`、符合声明 output schema 的 `structuredContent`，以及等价 JSON 文本；失败响应返回 `isError: true` 和稳定错误码。代码与文档模板均带 canonical 来源；索引、模板与别名使用同一快照，canonical 内容变化后调用 `godomaster_refresh_index` 原子刷新。验收计划按阶段选择默认深度，证据状态支持 `not_applicable`；验收评估只整理用户证据，不执行测试。静态检查、资源图和 detect 都是只读预检，不能替代 Godot 解析、导入、运行、测试或导出验证；写入、验证、测试和启动结果同样不构成验收证据。

写入工具的边界：仅允许 `.gd`、`.tscn`、`.tres`、`.gdshader`、`.shader`、`.cfg`、`.godot`、`.json`、`.md`、`.txt` 和 `.gitignore`；拒绝绝对路径、`..`、符号链接、`.git`、`.godot`、`node_modules`、`.env*`、密钥类文件与 Windows 保留名；单文件 512 KiB、单批 20 个文件/2 MiB；覆盖、patch、rename、delete 必须提供匹配的 `expectedSha256`，任一批次失败会回滚已写文件。引擎执行工具只接受 `GODOMASTER_GODOT_PATH` 的绝对可执行文件路径，不搜索 PATH、不接受项目内可执行文件；验证/测试的 argv 由固定模板生成，测试只额外接受项目内 `testRoot` 或 `scriptPath`。启动工具使用固定 argv，不拼接 shell；进程查询、日志和停止只接受当前 MCP 创建的 job ID。

## 范围与限制

- **不提供实时市场数据、销售预测、法律、税务或财务专业意见。** 相关 reference 提供工作流、检查表和升级路径，最终决策需由具备资质的人或团队复核。
- **不自动执行营销、社区、客服、后台、支付或商店操作。** MCP 默认只读，不会发布内容或修改线上配置；写入、引擎执行、编辑器桥与启动能力仅在显式开关下对配置的项目沙箱生效。
- **C# 内容目前不是等价支持轨道。** 代码模板和静态审计以 GDScript 为主；C# 项目仍需独立编译和测试。
- **Console porting、平台认证和平台持有者工作流不在当前文档范围。** 已覆盖的导出目标是文档中列出的桌面、Web 和移动平台。
- **文档中的 Godot 版本范围是指导范围，不是已验证保证。** 只有明确记录过测试的引擎版本才算验证；CI 只验证 GodoMaster 仓库本身。

## 测试

在仓库根目录运行：

```bash
# Skill 路由、SemVer、版本矩阵、lockfile、README tag、CHANGELOG、链接与 Logo 校验
node scripts/validate-skill.mjs

# Shell 安装器回归测试
bash tests/install.test.sh

# MCP 类型检查、构建与测试
cd mcp
npm ci
npm run check
npm pack --dry-run
```

`npm pack --dry-run` 检查包内容；实际 packed 安装与 stdio 冒烟必须按 [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) 在隔离目录中验证，不能只依赖 dry-run。升级与回滚步骤见 [MIGRATION.md](MIGRATION.md)。

GitHub Actions 在 Ubuntu、macOS 和 Windows 上运行 Skill 校验、安装器回归、MCP 测试与实际 packed 安装/stdio 冒烟；ShellCheck 在 Ubuntu 上单独运行。CI 验证的是 GodoMaster 仓库本身，不代表任何游戏项目或所有 Godot 版本、渲染器、平台已通过验证。

## 项目结构

```text
GodoMaster/
├── skill.json                    # 技能元数据与版本源
├── README.md                     # 中文文档（主页）
├── README.en.md                  # 英文文档
├── README.en-US.md               # 英文文档兼容入口
├── CLAUDE.md                     # 项目指引
├── CHANGELOG.md                  # 版本变更记录
├── MIGRATION.md                  # 升级与回滚指南
├── RELEASE_CHECKLIST.md          # 发布质量门禁
├── scripts/
│   └── validate-skill.mjs        # 结构与发布治理校验
├── LICENSE                       # MIT 许可证
├── install.sh                    # Shell 安装脚本
├── .mcp.json.example             # MCP stdio 配置模板（不会自动启用）
├── .gitignore
├── .claude-plugin/
│   ├── plugin.json               # 插件配置
│   └── marketplace.json          # 市场上架配置
├── mcp/                          # 独立 MCP 子包（默认只读，写入/引擎/编辑器/启动显式 opt-in）
│   ├── package.json              # 版本与 skill.json 一致
│   ├── package-lock.json
│   ├── README.md
│   ├── LICENSE
│   ├── data/                     # 搜索别名与精选模板元数据
│   ├── editor-addon/             # Godot 编辑器桥 addon
│   ├── src/                      # MCP server、索引、工具与安全层
│   └── test/                     # 单元、集成与 stdio 冒烟测试
└── .claude/skills/godomaster/     # 唯一技能源
    ├── SKILL.md                  # 主技能（阶段 + 路由）
    ├── lifecycle.json            # 8 个生命周期阶段与 reference 映射
    └── references/               # 33 个详细参考文档（00–32）
        ├── 00-workflow-and-versioning.md      # 工作流与版本门禁
        ├── 01-godot-project-setup.md          # 项目配置
        ├── 02-godot-editor-mastery.md         # 编辑器精通
        ├── 03-gdscript-pro.md                 # GDScript 进阶
        ├── 04-godot-nodes-scenes.md           # 节点与场景
        ├── 05-godot-2d-fundamentals.md        # 2D 基础
        ├── 06-godot-3d-fundamentals.md        # 3D 基础
        ├── 07-godot-physics.md                # 物理系统
        ├── 08-godot-animation.md              # 动画系统
        ├── 09-godot-ui-design.md              # UI 设计
        ├── 10-godot-audio.md                  # 音频系统
        ├── 11-godot-input-system.md           # 输入系统
        ├── 12-godot-export-deploy.md          # 导出发布
        ├── 13-godot-performance.md            # 性能优化
        ├── 14-godot-file-io.md                # 文件读写
        ├── 15-godot-shaders.md                # 着色器
        ├── 16-godot-networking.md             # 网络联机
        ├── 17-godot-testing.md                # 单元测试与 CI
        ├── 18-godot-architecture-tooling.md   # 架构与编辑器工具
        ├── 19-godot-localization.md           # 本地化
        ├── 20-godot-ai-behavior.md            # AI 行为系统
        ├── 21-godot-asset-pipeline.md         # 资产管线
        ├── 22-game-concept-preproduction.md   # 概念与立项
        ├── 23-game-design-balance.md          # 游戏设计与平衡
        ├── 24-prototyping-vertical-slices.md  # 原型与垂直切片
        ├── 25-production-management-scope.md  # 制作管理与范围
        ├── 26-art-audio-narrative-production.md
        ├── 27-ux-accessibility.md
        ├── 28-content-pipelines-data-validation.md
        ├── 29-qa-release-readiness.md
        ├── 30-launch-storefront-marketing-community.md
        ├── 31-live-ops-analytics-monetization.md
        └── 32-legal-rights-compliance.md
```

## 快速参考

### GDScript 基础结构

```gdscript
extends CharacterBody2D
class_name Player

const SPEED := 300.0
signal health_changed(new_health: int)

@export var max_health := 100
@onready var sprite := $Sprite2D

var health: int
var velocity := Vector2.ZERO

func _ready() -> void:
    health = max_health

func _physics_process(delta: float) -> void:
    var direction := Input.get_axis("move_left", "move_right")
    velocity.x = direction * SPEED
    move_and_slide()
```

### 常用节点组合

```text
Player (CharacterBody2D)
├── CollisionShape2D
├── Sprite2D / AnimatedSprite2D
├── AnimationPlayer
├── Camera2D
├── Hitbox (Area2D) → CollisionShape2D
└── Hurtbox (Area2D) → CollisionShape2D

HUD (CanvasLayer)
├── MarginContainer
│   ├── HealthBar (TextureProgressBar)
│   └── ScoreLabel (Label)
```

### 渲染器选择

| 渲染器 | 适用场景 |
|--------|----------|
| **Forward+** | 桌面端，高画质 |
| **Mobile** | 中端设备，画质与性能平衡 |
| **Compatibility** | 低端设备、Web、老旧硬件 |

### 碰撞层规划

```text
Layer 1: 玩家      Mask: 2,3,4
Layer 2: 墙壁      Mask: (无)
Layer 3: 敌人      Mask: 1,2
Layer 4: 拾取物    Mask: 1
```

## 许可证

MIT，详见 [LICENSE](LICENSE)。
