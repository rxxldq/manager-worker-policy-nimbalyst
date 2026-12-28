# manager-worker-policy-nimbalyst

[English](README.en.md)

在 [Nimbalyst](https://nimbalyst.com/) 里用的经理与 worker 协作 skill，给 Claude Code 和 Codex 用。大任务先拆成任务卡，派给合适的模型，最后按实际文件和测试验收。它还会记录需求、给每条输入分类，并在换会话时写交接。

## 先装 Nimbalyst

这个 skill 在 Nimbalyst 里运行，先把这些装好：

- Nimbalyst：开源桌面工作台，用来运行 Claude Code、Codex 等编码 agent。MIT 许可，有 macOS、Windows、Linux 版。
- Claude Code 或 Codex，至少一个。
- Node 18+，不需要安装依赖。

链接：

- [官网](https://nimbalyst.com/)
- [GitHub](https://github.com/nimbalyst/nimbalyst)
- [下载页](https://github.com/nimbalyst/nimbalyst/releases/latest)

本 skill 是第三方作品，与 Nimbalyst 官方没有隶属关系。

没有用 Nimbalyst 的话，请装[通用版](https://github.com/rxxldq/manager-worker-policy)。

## 和通用版的区别

两个 skill 二选一，不用两个都装。

| | 通用版 | Nimbalyst 版 |
|---|---|---|
| 适合谁 | 在 Claude Code 或 Codex 里用，一家或两家都行 | 在 Nimbalyst 里用 Claude Code 或 Codex |
| 前置 | Claude Code 或 Codex，Node 18+ | 另外要先装 Nimbalyst |
| 开场问答和需求记录 | 补问一次偏好，不写记录文件 | 问答后把需求写进 `nimbalyst-local/project-brief.json` |
| 输入分类与换会话交接 | 按消息类型处理，不留记录文件 | 每条输入先分类，阶段结束写交接文件 |
| 拦截 hook | 没有 | 可选，只对 Claude Code 生效，默认不启用 |
| 安装目录名 | manager-worker-policy | manager-worker-policy-nimbalyst |

## 能做什么

- 把大任务拆成任务卡，写清目标、输入、输出、验收和停止条件。
- 按任务风险和你填的额度档位，建议派给 Claude 还是 Codex。高风险不降档。
- 两家都用或只用一家都行。只用一家时，同一家里的轻档、主力、顶档按风险分工。
- 开场问清影响安排的偏好，把结果和需求摘要记进 `nimbalyst-local/`。
- 每条输入先分类：新需求、补充、纠正、继续、问题、状态、告知、取消。同阶段的补充和纠正复用原 worker。
- 让另一个模型只读复核。问题分高、中、低三级，最多两轮，只有“高”会挡住交付。
- 阶段结束写交接文件，换会话或换经理时从交接继续。
- 可选：用 Claude Code 项目 hook 检查流程有没有走到位。

## 安装 skill

仓库根目录就是 skill 目录。先装好 Nimbalyst，再装自己要用的 Claude Code 或 Codex。

Claude Code，Windows PowerShell：

```powershell
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git (Join-Path $HOME '.claude/skills/manager-worker-policy-nimbalyst')
```

Claude Code，macOS / Linux：

```sh
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git ~/.claude/skills/manager-worker-policy-nimbalyst
```

Codex，Windows PowerShell：

```powershell
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git (Join-Path $HOME '.codex/skills/manager-worker-policy-nimbalyst')
```

Codex，macOS / Linux：

```sh
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git ~/.codex/skills/manager-worker-policy-nimbalyst
```

不用 git 的话，可以到 [最新 release](https://github.com/rxxldq/manager-worker-policy-nimbalyst/releases/latest) 下载，或在 GitHub 页面选择 Code → Download ZIP。解压后把文件夹命名为 manager-worker-policy-nimbalyst，放进对应的 skills 目录。确认该目录里直接有 SKILL.md，没有多套一层同名目录。最后重新打开会话，让宿主加载 skill。

## 启用拦截 hook（可选）

hook 是 Claude Code 的项目 hook，默认不启用。Codex 没有同等拦截，只能靠 skill 里的规则文字。请在具体项目里启用，不要在用户主目录启用。

在 skill 根目录运行：

```sh
node scripts/setup.cjs <项目目录>
```

它只往屏幕打印两段 JSON，不写任何文件，也不改全局配置。两段 JSON 之间隔一个空行。

- 第一段给出项目启用文件的路径和内容。你自己在项目里创建 `nimbalyst-local/manager-policy.json`：

```json
{
  "schemaVersion": 1,
  "enabled": true
}
```

- 第二段是 `{"hooks": {...}}`。把它合并进该项目的 `.claude/settings.local.json`，保留里面已有的设置和 hook。SessionStart、UserPromptSubmit、PreToolUse、PostToolUse 四个事件各一项，命令都指向本 skill 的 `scripts/hook.cjs`，路径是绝对路径。

合并后新开一个会话，让宿主加载。

关闭：

- 把 `manager-policy.json` 里的 `enabled` 改成 `false`。
- 或者从 `.claude/settings.local.json` 里删掉那四项 hook。
- 删掉启用文件，检查也会停。

关闭由你来做。hook 会拦住经理用编辑工具改启用文件。

它会拦：

- 没有已记录的真实问答，或需求记录无效时，除只读和流程工具外的操作。
- 当前轮没有有效的路由 READY 回执时，同样这些操作。
- 格式不合格的任务卡和需求记录。
- worker 模式下，经理用编辑工具写 `nimbalyst-local/` 以外的文件。

交接文件、任务卡和需求记录这些流程文件可以照常写，格式要合格。交接文件只能写在 `nimbalyst-local/handoff/` 下。

它不拦：

- 只读工具、流程工具（Read、Glob、Grep、Skill、ToolSearch、TodoWrite、计划模式和提问工具）。
- 子 agent 的操作。
- 项目没有启用文件，或 `enabled` 为 `false` 时的一切操作。

它也不判断消息的含义，不证明模型真的被调用、复核真的发生过。shell 命令和手工操作仍可能绕过它。原宿主权限继续生效，它不增加推送、发布、花钱或删除的权限。

## 什么时候启用

分工只用在够大的任务上。普通聊天、问答和单步小改不启用，也不问。先读 `config.local.json` 的 `start`，缺了就读 `config.json`。这个设置决定大任务怎么启用：

- `ask`：默认，没写也按它。遇到够大的任务，问一次“这个任务按分工做，还是我直接做？”，同一段对话只问一次。
- `auto`：直接按分工做，开头用一句话告诉你，随时可以说“直接做”退出。
- `manual`：只有你点名才启用，比如说“按分工做”或“当经理来推进”。

想自动启用，在 skill 根目录的 `config.local.json` 写 `{"start":"auto"}`。文件没有就新建，已有就只改这一项。你当次说的话优先于设置：说“按分工做”就启用且不再问，说“直接做”或“这次不用分工”，本段对话就不启用。

它不会改你的回答风格，也不会覆盖你已有的 CLAUDE.md、AGENTS.md、项目规则和权限。有冲突时按你的。

可选的 hook 在你手动启用的项目里才生效，它不读 `start`，也听不懂“直接做”。想让普通对话不受拦截，把项目启用文件里的 `enabled` 改成 `false`，或移除该项目的 hook。

## 只用一个也行

默认两家都用。只用 Codex 时，把下面的内容写进 `config.local.json`。已有其他设置时只改 `use`。

```json
{"use": "codex"}
```

`use` 可填 `both`、`claude`、`codex`。两个文件都没有这一项时，经理会问你用哪几家，再写进 `config.local.json`；写了就不再问，两家都用也可以写 `"use": "both"`。改成单家后：

- 路由只看这一家的额度和模型。另一家的模型名可以不填，`workerPreference` 和 `highRiskWorker` 不再起作用。
- 你当前会话里的模型当经理，只规划、派发、验收。干活的是同一家的别的模型。
- 复核和独立方案也换同一家的另一个模型。没有别的模型可用时才让同一模型复核，汇报里会写明。
- 任务卡的 `manager` 可以省略，写成另一家会 HOLD。
- 启用了 hook 的项目一样适用：缺 READY 的提示里，示例命令用这一家的额度参数。

按风险用到的配置项，把 `<家>` 换成 `claude` 或 `codex`：

| 风险 | 用的档位 | 配置项 |
|---|---|---|
| 低风险的机械、实施任务 | 轻档 | `providers.<家>.light`，没填就用主力 |
| 中风险，以及低风险的规划、复核 | 主力 | `providers.<家>.main` |
| 高风险 | 顶档，不降档，不需要顶档入口证据 | `providers.<家>.top` |

例一，只用 Codex。把 `use` 改成 `codex`，只需要给 Codex 的额度。下面是 2026-12-28 的实际输出，模型名随本机列表变化。

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6-luna | 单家模式（use=codex）：低风险的机械或实施任务使用轻档。
```

不给额度时，输出只提这一家：

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json
```

```text
HOLD NO_WORKER_AVAILABLE: codex 额度为 unknown，暂停新模型任务。 Next: 请用户查看 codex 额度后加 --codex green|yellow|red，或提供有效 --usage 文件。
```

例二，只用 Claude。个人设置写 `{"use":"claude"}`，只需要给 Claude 的额度：

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --claude green
```

```text
READY claude haiku | 单家模式（use=claude）：低风险的机械或实施任务使用轻档。
```

## 怎么用

可以直接对 AI 说：

- “当经理来推进这个任务，先问我几个会影响安排的问题，再拆成任务卡。”
- “这条是补充，按原任务继续。”
- “按额度安排模型：Claude green，Codex yellow；高风险不要降档。”
- “让另一个模型只读复核这次改动，按高、中、低列出问题。”
- “这个阶段做完了，写一份交接。”

规则和字段细节见 [SKILL.md](SKILL.md) 与 [Nimbalyst 约定](references/nimbalyst.md)。

在 skill 根目录试跑路由。下面是 2026-12-28 用默认配置跑出的实际结果。当天主力是 `gpt-6.2-sol`，顶档是 `gpt-6.3-astra`，轻档是 `gpt-6-luna`。名字随本机列表变化。它只判断可以派给谁，不会生成示例卡里的文件：

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6.2-sol | 低/中风险使用首选主力。
```

自己的任务按 [任务卡说明](references/task-card.md) 填写。

- 额度自己查看后给出。不提供就是 unknown。
- `--usage usage.json` 输入百分数。
- `--claude` / `--codex` 覆盖某一家的最终档位。
- `--json` 得到结构化结果。
- HOLD 按 Next 处理。
- READY 只表示可以派发，不表示已经调用或验收。

Codex 派发保留 `--sandbox workspace-write`，只读审查用 `--sandbox read-only`，任务正文从标准输入传入。Claude 使用宿主自带的子 agent。模型、阈值与退出码见 [模型说明](references/models.md)。

## 换新模型

默认按系列自动选本机列表里版本号最高的可见模型。Codex 更新本机列表后，下次路由就会用新版本，同一任务中途不换。通常什么都不用改。在 skill 根目录查看各档会用什么，以及列表里还有哪些模型：

```sh
node scripts/route.cjs --models
```

要固定 Codex 主力，在 `config.local.json` 里写确切名字：

```json
{"providers": {"codex": {"main": "gpt-6.1-sol"}}}
```

删掉这一项就恢复默认。出现全新系列时，把 `latest:` 后面改成新系列名，只用小写字母和数字。默认主力、顶档、轻档分别是 `latest:sol`、`latest:astra`、`latest:luna`。每个位置只填一个名字，没有备用列表。启用的名字不能含空白，解析前后都不能重复。

任务卡的 `requestedModel` 可填配置原值或解析出的名字。自动主力和轻档按原名派发同系列仍可见的旧版。自动顶档只用最新一代。指定旧版会返回 `HOLD MODEL_UNSUPPORTED`。要用旧版，在 `config.local.json` 的 `providers.codex.top` 写确切名字。Claude 用 `sonnet`、`opus` 等别名跟随宿主。经理模型在宿主里单独选。

### 从旧版升级

用 git 安装且改过 `config.json` 的，先把它备份到 skill 目录外，再运行 `git restore config.json`。运行 `git pull` 后，对照备份，把个人改动写进同目录的 `config.local.json`。以后升级直接拉取即可。想自动选最新，就别抄回旧的 Codex 名字。

用 zip 安装的，先备份旧设置，覆盖时保留 `config.local.json`。旧的个人改动也写进这个文件。升级后运行 `node scripts/route.cjs --models` 查看结果。

## 灵感来源

纠错和精简规则这两块，思路来自 Lauren Tan（网名 poteto）：

- 演讲 [All Code Is Slop (Except Mine)](https://www.youtube.com/watch?v=O_zcc6Xl12g)，AI Engineer，2026-11-14。
- 开源插件 [pstack](https://github.com/cursor/plugins/tree/main/pstack)，MIT 许可。

pstack 的 [/correct](https://github.com/cursor/plugins/blob/main/pstack/skills/correct/SKILL.md)：反复犯的错先改架构，再靠类型和 lint，再靠测试，文字规则放最后。问题已经很多时，只拦新增的。已经不会再犯的规则就删掉。对应本项目的“纠错变成检查”“旧账只减不增”“规则文件保持精简”。

[/arena](https://github.com/cursor/plugins/blob/main/pstack/skills/arena/SKILL.md)（多个候选各做同一份任务再合并）和 [/interrogate](https://github.com/cursor/plugins/blob/main/pstack/skills/interrogate/SKILL.md)（审查发现要能跑出来才算数），分别和本项目的“独立方案”“说不清怎么发生就不报”做法相近，没有当作来源。

本项目是独立作品，与 Lauren Tan、Cursor、Nimbalyst 官方都没有隶属关系。

## 限制

- 2026-12-12 在 Claude Code 2.1.326 命令行里实测过 hook：没回答偏好时拦截，路由通过后放行，worker 模式下拦住经理改文件，换一轮后旧放行失效。提问这一步用模拟回答代替。
- 还没有在 Nimbalyst 界面里实测。skill 加载、提问框和整套流程请先在小项目里试。
- hook 只检查事件里的结构和绑定，不能当作系统隔离或不可篡改的保证。Codex 没有同等拦截。
- 脚本只检查任务卡结构、入口字段和额度档位。它不理解任务内容，拦不住手工绕过。风险、能力、证据和待审文件的哈希仍由经理核实。
- 额度要自己提供，脚本不会自动更新。
- 路由脚本不联网，不启动 Codex。查模型时只取本机 `$CODEX_HOME/models_cache.json`（默认 `~/.codex/models_cache.json`）中 `models[]` 的 `slug` 和 `visibility`，不使用凭据或 `identity`，顶档模型用过几次要自己记。授权由用户和宿主控制。
- hook 的状态默认存在用户主目录下的 `.manager-worker-policy/state`。里面有哈希、标识、时间、任务卡路径和派发结果，没有提问和答案原文。
- 信息不足或所选供应商额度未知时，脚本给出 HOLD 和下一步，不猜。
- 路由脚本只覆盖 Claude 和 Codex。
- 自动选择依赖 Codex 的本机列表，文件格式没有公开承诺。格式变化时，依赖这一档的任务会返回 `HOLD MODEL_LIST_UNAVAILABLE`。运行一次 `codex debug models` 让 Codex 更新列表后重跑，仍缺就更新 Codex 或固定名字。
- 列表里有模型，账号也可能无权调用。新版的价格和额度消耗可能不同。自动选择只比较版本号，不评估质量。
- 没做过对照实验，不声称能省多少 token 或提升多少质量。
- `nimbalyst-local/` 是本 skill 自己约定的目录名。
- READY 只表示可派发。模型调用、文件修改、发布由宿主执行。本 skill 不增加推送、发布、花钱或删除的权限。

## 自定义与测试

在 `config.local.json` 里只写想改的项。默认值见 [config.json](config.json)。`providers` 按家和档位合并，`thresholds` 按组和窗口合并，其他顶层设置整项覆盖。`null` 会参与校验。Git 忽略个人文件。例如，低/中风险优先用 Claude，把 5 小时窗口的 yellow 阈值改为 65%：

```json
{
  "workerPreference": "claude",
  "thresholds": {"yellow": {"h5": 65}}
}
```

模型与推理强度分开选择，细节见 [模型说明](references/models.md)。换模型的步骤见 [换新模型](#换新模型)。

```sh
node --test scripts/test-hook.cjs
node --test scripts/test-route.cjs
node scripts/check-readme.cjs
```

最后一条检查两份 README 的禁用句式和相对链接。

其他规则见 [policy.md](references/policy.md)、[plan-card.md](references/plan-card.md) 和 [review-card.md](references/review-card.md)。

更新记录见 [CHANGELOG.md](CHANGELOG.md)。

## 协议

MIT，许可全文见 [LICENSE](LICENSE)。复核卡模板改写自 agent-cast（MIT，https://github.com/KKKKhazix/khazix-skills/tree/main/agent-cast），许可全文见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
