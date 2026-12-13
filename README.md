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
| 适合谁 | 只用 Claude Code 或 Codex | 在 Nimbalyst 里用 Claude Code 或 Codex |
| 前置 | Claude Code 或 Codex，Node 18+ | 另外要先装 Nimbalyst |
| 开场问答和需求记录 | 补问一次偏好，不写记录文件 | 问答后把需求写进 `nimbalyst-local/project-brief.json` |
| 输入分类与换会话交接 | 按消息类型处理，不留记录文件 | 每条输入先分类，阶段结束写交接文件 |
| 拦截 hook | 没有 | 可选，只对 Claude Code 生效，默认不启用 |
| 安装目录名 | manager-worker-policy | manager-worker-policy-nimbalyst |

## 能做什么

- 把大任务拆成任务卡，写清目标、输入、输出、验收和停止条件。
- 按任务风险和你填的额度档位，建议派给 Claude 还是 Codex。高风险不降档。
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

## 怎么用

可以直接对 AI 说：

- “当经理来推进这个任务，先问我几个会影响安排的问题，再拆成任务卡。”
- “这条是补充，按原任务继续。”
- “按额度安排模型：Claude green，Codex yellow；高风险不要降档。”
- “让另一个模型只读复核这次改动，按高、中、低列出问题。”
- “这个阶段做完了，写一份交接。”

规则和字段细节见 [SKILL.md](SKILL.md) 与 [Nimbalyst 约定](references/nimbalyst.md)。

在 skill 根目录试跑路由。下面的输出来自实际运行。它只判断可以派给谁，不会生成示例卡里的文件：

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6.1-sol | 低/中风险使用首选主力。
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

1. 运行 `codex debug models`，看本机 Codex 支持哪些模型。输出是 JSON，`slug` 就是模型名；在 codex-cli 0.177.4 上核对过。列表里没有所需模型，就先更新 Codex。Claude 一侧用 `sonnet`、`opus` 这类别名时，会跟随宿主指向的版本，一般不用改。
2. 打开 skill 目录里的 `config.json`，改对应的名字。每个位置只填一个名字，没有备用列表。

   | 配置项 | 档位 |
   |---|---|
   | `providers.claude.main` | 主力 |
   | `providers.claude.top` | 顶档 |
   | `providers.codex.main` | 主力 |
   | `providers.codex.top` | 顶档 |

   只改 `providers` 段里的名字，文件其余内容保留。

   例如，把 Codex 顶档从 `gpt-6-astra` 换成 `gpt-6.3-astra`，修改后的 providers 段如下：

   ```json
   {
     "providers": {
       "claude": { "main": "sonnet", "top": "opus" },
       "codex": { "main": "gpt-6.1-sol", "top": "gpt-6.3-astra" }
     }
   }
   ```

3. 跑测试：`node --test scripts/test-route.cjs`。
4. 核对实际选中的模型：`node scripts/route.cjs examples/card.json --codex green`。这条示例卡走 Codex 主力；顶档要用满足顶档入口的卡才会选到。
5. 换回旧模型：把名字改回去，再跑一次测试。

- 四个名字不能重复，不能有空格。
- 旧任务卡里 `requestedModel` 写的是被换掉的名字时，会返回 `HOLD MODEL_UNSUPPORTED`。把卡里的名字一起改掉。
- 经理用哪个模型，在 Claude Code 或 Codex 里自己选，不归 `config.json` 管。换顶档时不用跟着换。

这个脚本不调用模型，测试通过不代表你的账号能用这个模型。

### 从旧版升级

用 git 安装的，在 skill 目录按下面的步骤操作：

1. 改过 `config.json` 的，先把它复制到 skill 目录外备份，再运行 `git checkout -- config.json` 还原。没改过的跳过这步。
2. 运行 `git pull`。
3. 对照备份，把自己的改动重新填进新的 `config.json`。
4. 跑 `node --test scripts/test-route.cjs`。

用 zip 安装的，先备份 `config.json`，下载最新 release 覆盖，再照第 3、4 步做。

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
- 脚本不读账户凭据，不联网，顶档模型用过几次要自己记。授权由用户和宿主控制。
- hook 的状态默认存在用户主目录下的 `.manager-worker-policy/state`。里面有哈希、标识、时间、任务卡路径和派发结果，没有提问和答案原文。
- 信息不足或所选供应商额度未知时，脚本给出 HOLD 和下一步，不猜。
- 路由脚本只覆盖 Claude 和 Codex。
- 模型名会过时。默认名称来自作者 2026 年 12 月的设置，不代表你的宿主支持，派发前要核对。
- 没做过对照实验，不声称能省多少 token 或提升多少质量。
- `nimbalyst-local/` 是本 skill 自己约定的目录名。
- READY 只表示可派发。模型调用、文件修改、发布由宿主执行。本 skill 不增加推送、发布、花钱或删除的权限。

## 自定义与测试

修改 [config.json](config.json) 里的模型名、workerPreference、highRiskWorker 和 thresholds。模型与推理强度分开选择，细节见 [模型说明](references/models.md)。换模型的步骤见 [换新模型](#换新模型)。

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
