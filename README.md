# GodoMaster

<p align="center">
  <img src="icon.png" width="128" height="128" alt="GodoMaster"><br>
  <img src="https://img.shields.io/github/stars/aetik-yue/GodoMaster?style=flat-square&label=stars" alt="Stars">
  <img src="https://github.com/Aetik-yue/GodoMaster/actions/workflows/ci.yml/badge.svg" alt="CI">
</p>

[**English**](README.en.md) | **简体中文**

基于 Godot 官方文档打造的 Claude Code 游戏开发技能包，覆盖 Godot 4.3–4.6 完整开发工作流。

## 包含内容

| 领域 | 覆盖范围 |
|------|----------|
| **项目配置** | 渲染器选择、目录结构、.gitignore、自动加载、输入映射 |
| **编辑器** | 快捷键、面板、调试器、性能监视器、远程场景树 |
| **GDScript** | 类型系统、@export、信号、移动模式、状态机、对象池 |
| **节点与场景** | 完整节点参考、场景组合、生命周期、组件模式 |
| **2D 开发** | 精灵、TileMapLayer、地形、视差滚动、2D 光照、粒子、相机 |
| **3D 开发** | 模型导入、PBR 材质、灯光、环境、雾、天空、导航 |
| **物理系统** | 碰撞层、受击箱/伤害箱、射线检测、刚体、关节 |
| **动画系统** | AnimationPlayer、Tween（链式/并行/缓动）、AnimationTree、程序化动画 |
| **UI 设计** | Control 节点、布局、锚点、主题、对话系统、背包 UI |
| **音频系统** | 音频总线、音效池、空间音频、动态音乐分层 |
| **输入系统** | Input Map、原始输入、手柄、触屏、虚拟摇杆、按键重映射 |
| **导出发布** | Windows/Mac/Linux/Web/Android/iOS、CI/CD、Steam/itch.io |
| **性能优化** | 性能分析、DrawCall、MultiMesh、遮挡剔除、对象池 |
| **文件读写** | 存档系统、JSON、ConfigFile、CSV、Resource、加密 |
| **着色器** | 2D 特效（溶解、描边、水面）、3D 材质（全息、力场）、后处理 |
| **网络联机** | ENet、RPC、MultiplayerSpawner/Synchronizer、大厅、客户端预测 |
| **单元测试** | GdUnit4 框架、单元测试、场景测试、Mock 模拟、CI/CD 自动化集成 |
| **架构与工具** | 自定义 Resource 架构、@tool 脚本、GDExtension (C++)、EditorPlugin、EditorScript |
| **本地化** | tr()、TranslationServer、.po/.csv 导入、复数规则、伪本地化、RTL |
| **AI 行为** | 状态机、行为树、效用 AI、NavigationAgent 寻路/避障、LimboAI |
| **资产管线** | ResourceImporter、EditorImportPlugin、自定义加载器/保存器、Addon 生态 |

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
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.4.0/install.sh \
  | bash -s -- --ref v2.4.0
```

固定到完整 commit SHA：

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.4.0/install.sh \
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
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.4.0/install.sh \
  | bash -s -- --ref v2.4.0 --check

# 强制重新安装固定 tag
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.4.0/install.sh \
  | bash -s -- --ref v2.4.0 --force
```

### 手动复制

在仓库根目录执行：

```bash
mkdir -p "$HOME/.claude/skills"
cp -R .claude/skills/godomaster "$HOME/.claude/skills/"
```

目标结构应包含 22 个参考文档（`00`–`21`）：

```text
~/.claude/skills/
└── godomaster/
    ├── SKILL.md              # 主入口（路由 + 快速参考）
    └── references/           # 22 个详细参考文档
        ├── 00-workflow-and-versioning.md
        ├── 01-godot-project-setup.md
        ├── 02-godot-editor-mastery.md
        ├── ...
        ├── 18-godot-architecture-tooling.md
        ├── 19-godot-localization.md           # 本地化
        ├── 20-godot-ai-behavior.md            # AI 行为系统
        └── 21-godot-asset-pipeline.md         # 资产管线
```

## 使用方式

输入 `/godomaster` 调用主技能，或在对话中提及 Godot 相关关键词自动加载对应参考：

| 你说 | 自动加载 |
|------|----------|
| "新建一个 Godot 项目" | 项目配置 |
| "写一个角色移动脚本" | GDScript + 物理 |
| "做一个溶解着色器" | 着色器 |
| "实现存档功能" | 文件读写 |
| "优化 DrawCall" | 性能优化 |
| "怎么做多人联机" | 网络联机 |
| "搭建主菜单 UI" | UI 设计 |
| "添加背景音乐和音效" | 音频系统 |

## Agent 集成（可选）

如果你在使用 `godot-master` 等 Godot 相关的 Agent，可以让 Agent 也能调用技能包的知识库。编辑 Agent 的配置文件（如 `~/.claude/agents/godot-master.md`），在「知识范围」段落前添加：

```markdown
## 知识库

当需要查阅详细技术参考时，读取以下 GodoMaster 技能包文件：

- **主入口**：`~/.claude/skills/godomaster/SKILL.md`（路由索引 + 快速参考）
- **参考文档目录**：`~/.claude/skills/godomaster/references/`，共 22 个模块（00–21）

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
```

配置完成后，Agent 在回答 Godot 问题时会自动查阅这些参考文档，与 Skill 共用同一套知识库。

## MCP 集成（可选，只读 stdio MVP）

仓库提供独立的 `mcp/` 子包，通过 stdio 向 MCP 客户端暴露 GodoMaster 知识库。该服务只读：不启动 Godot 编辑器或项目、不执行项目代码、不运行测试、不导入资源，也不写入任何项目文件。`detect` 在显式配置 Godot 路径时，最多以固定 `--version` 参数做受限版本探测，不加载项目。插件市场安装不会自动安装、配置或启用此 MCP；需要用户手动配置客户端。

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
- `env.GODOMASTER_SKILL_ROOT` 指向 canonical skill 目录 `.../GodoMaster/.claude/skills/godomaster`。
- 可选 `env.GODOMASTER_GODOT_PATH` 显式指定 Godot 可执行文件的绝对路径；示例使用占位路径，不需要时请删除该键。路径必须解析为项目外的常规文件；探测仅使用固定 `--version` 参数，不加载项目。
- 可选 `env.GODOMASTER_PROJECT_ROOT` 固定默认项目根目录，并作为静态检查的沙箱边界；显式 `projectRoot` 默认不得越界。
- 未配置项目根时，显式 `projectRoot` 默认被拒绝；只有确需未配置边界模式时才设置 `env.GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`。
- 如需允许越界，必须显式设置 `env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`，默认关闭。

仓库不提供实际的 `.mcp.json`，也不会自动启用 MCP。完整配置、安全边界与排障说明见 [mcp/README.md](mcp/README.md)。

### MCP 工具

| 工具 | 作用 |
|------|------|
| `godomaster_catalog` | 列出参考、路由、能力、模板与索引统计 |
| `godomaster_route_task` | 按任务排序 canonical 路由，并给出验收计划建议 |
| `godomaster_search_knowledge` | 在 canonical 参考中做确定性关键词搜索 |
| `godomaster_get_reference` | 读取参考概览、章节、清单或全文 |
| `godomaster_get_version_info` | 查询版本、Godot 版本门禁与验证证据 |
| `godomaster_detect_godot` | 只读检测项目配置与版本上下文，不启动 Godot 项目 |
| `godomaster_inspect_project_static` | 对 Godot 项目执行只读静态检查 |
| `godomaster_plan_acceptance` | 基于 canonical 清单生成验收计划，可附项目静态预检 |
| `godomaster_evaluate_acceptance` | 评估用户提供的验收证据，不执行命令或 Godot |
| `godomaster_generate_code` | 返回带来源与约束的代码模板，不写文件 |
| `godomaster_refresh_index` | 原子刷新内存中的 canonical 索引，不写文件 |

MCP 提供 catalog、version、version-gates、reference、full-reference、section-reference、checklist resources，以及 intake、implement-with-evidence、review-change、acceptance-report prompts。`godomaster_get_reference` 支持 `overview`、`checklist`、`section`、`full`；静态检查支持 `offset`、`limit`、状态/规则/文件/置信度筛选，并通过 `nextOffset` 与 `resultFingerprint` 支持继续读取和页间一致性检查。静态检查的 `summary` 与 `omittedByStatus` 在截断前计算，严重失败不会因结果上限被静默隐藏。所有成功工具响应承诺包含 `schemaVersion: 1`、符合声明 output schema 的 `structuredContent`，以及等价 JSON 文本；失败响应返回 `isError: true` 和稳定错误码。代码模板以 GDScript 为主；索引、模板与别名使用同一快照，canonical 内容变化后调用 `godomaster_refresh_index` 原子刷新。验收计划可附静态预检，验收评估只整理用户证据，不执行测试。静态检查与 detect 都是只读预检，不能替代 Godot 解析、导入、运行、测试或导出验证。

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

GitHub Actions 在 Ubuntu、macOS 和 Windows 上运行 Skill 校验、安装器回归、MCP 测试与实际 packed 安装/stdio 冒烟；ShellCheck 在 Ubuntu 上单独运行。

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
├── mcp/                          # 独立只读 stdio MCP 子包
│   ├── package.json              # 版本与 skill.json 一致
│   ├── package-lock.json
│   ├── README.md
│   ├── LICENSE
│   ├── data/                     # 搜索别名与精选模板元数据
│   ├── src/                      # MCP server、索引、工具与安全层
│   └── test/                     # 单元、集成与 stdio 冒烟测试
└── .claude/skills/godomaster/     # 唯一技能源
    ├── SKILL.md                  # 主技能（路由 + 快速参考）
    └── references/               # 22 个详细参考文档（00–21）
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
        └── 21-godot-asset-pipeline.md         # 资产管线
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
