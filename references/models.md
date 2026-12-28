# 模型与额度

默认值见 [config.json](../config.json)。同目录的 `config.local.json` 可单独覆盖每家每档和每组阈值的各个窗口。其他顶层项整体替换。

| 档位 | Claude | Codex | 用途 |
|---|---|---|---|
| 主力 | `providers.claude.main` | `providers.codex.main` | 规划、实现、调试、分析和通常审查 |
| 轻档，可选 | `providers.claude.light` | `providers.codex.light` | 低风险的机械和实施任务；两家都用时只在 `requestedModel` 指定时使用，只用一家时自动选用，没填就用主力 |
| 顶档，默认关闭 | `providers.claude.top` | `providers.codex.top` | 下面两个入口；只用一家时高风险直接用 |

两家都用时，低/中风险的主力按 `workerPreference` 选，默认 `auto`；高风险固定 Claude 主力。两项都可在配置里改；风险和能力仍须经理判断。用户明确指定模型优先，不自动替换。经理角色的模型由用户或宿主选择，脚本不会更改当前会话。

## 顶档只有两个入口

1. 主力确有能力失败证据：目标清楚、材料齐全、已合理尝试，且证据显示需要更强判断。先排除环境、权限、登录、额度、工具不支持和材料缺失。填 `topTrigger=capability-failure` 和非空 `failureEvidence`，经理核实证据。
2. 冻结候选后的整体最后检查：原件对照、原生检查、主力实现及通常独立审查已通过。填 `topTrigger=final-review`、`checksPassed=true` 和真实 64 位十六进制 `candidateSha256`，经理核对实际候选。

任务叫规划、架构、高风险、审查或返工都不自动获得顶档。顶档不能用来弥补额度不足。指定顶档名称同样受入口限制。

`tier=top` 默认用 `manager` 所在供应商的顶档，未填 manager 时两家都用为 Claude，只用一家为这一家；明确 requestedModel 时用该名称所属供应商。顶档入口成立后，供应商 green 可放行；yellow 仅 risk=high 放行，low/medium 返回 HOLD TOP_TIER_UNAVAILABLE，等待额度回到 green 后在任务边界重跑，或改用主力。red 或 unknown 就 HOLD，不跨供应商替代；requestedModel 指定顶档时同样适用。

一次整体交付候选默认最多一次顶档最后检查，只选一位 reviewer。只传必要源材料、约束、候选与哈希、已验项目和未决问题，不让顶档做机械修复或复述日志。经理负责跟踪使用次数；脚本只写额度历史，不会记忆上次 READY。新缺陷证明仍需顶档时，经理记录具体原因后安排。

## 只用一家

`use` 为 `claude` 或 `codex` 时只看这一家的额度和模型。另一家的模型名可以不填或不合法，`workerPreference`、`highRiskWorker` 被忽略，usage 输出仍有两家字段但另一家不参与判断。经理是用户当前会话，脚本不选。

| 任务 | 选用 |
|---|---|
| 低风险，kind 为 mechanical 或 implementation | 轻档；没填 `light` 就用主力 |
| 中风险，以及低风险的 planning、review | 主力 |
| 高风险 | 顶档，不降档，不需要 `topTrigger` |

- 明确写 `tier=top` 的低/中风险卡仍须满足上面两个顶档入口和额度限制；高风险卡写 `tier=top` 不另要证据。
- `requestedModel` 照旧优先。指定另一家的模型返回 HOLD MODEL_UNSUPPORTED，提示改 `use` 或改卡。`manager` 写了另一家返回 HOLD CARD_INVALID，省略时默认这一家。
- green、yellow 可派，高风险 yellow 也可派。red、unknown 返回 HOLD：高风险为 HIGH_RISK_WAIT，其余为 NO_WORKER_AVAILABLE，按 Next 等待或提供这一家的档位。

## 模型与推理强度分开选

先满足模型入口，再按任务选强度。降低强度不能作为扩大顶档调用的理由。Codex 顶档默认 medium；边界清楚、非高风险且非整体最后检查的单点判断可选 low。high、xhigh、max 应写明为什么需要更多判断，明确困难任务可从合适强度开始，不逐档付费重跑。

Codex 主力保留主力强度设置，不凭其他模型的旧比较降强度。Claude 不照搬 Codex 的强度名称。用户指定的强度不可替换；宿主不支持就停下报告。经理在派发正文写清强度与理由，用宿主对应参数传入；公开路由只返回模型，不选择或验证强度。

同一任务不自动换模型或强度，高风险不因额度紧张降低强度。比较总任务成本时分别看成功率、返工、总 token、缓存、时间、订阅额度和现金；没有对照数据就不作效果承诺。

## 换新模型

运行 `node scripts/route.cjs --models` 查看各档的配置和实际名字，最后一行是可见的 Codex 名字。这个选项单独使用。各档都能解析退出 0，有缺项或配置值非法退出 2，参数或配置文件读取、语法、根对象错误退出 1。

Codex 默认主力、顶档、轻档分别用 `latest:sol`、`latest:astra`、`latest:luna`。Codex 自己更新列表后，下次路由生效，同一任务中途不换。换系列时只改 `latest:` 后的小写字母和数字。Claude 填 `sonnet`、`opus` 等宿主别名。每档只填一个名字，没有备用列表。经理在宿主里单独选。

2026-12-28 本机列表选出的主力、顶档、轻档分别是 `gpt-6.2-sol`、`gpt-6.3-astra`、`gpt-6-luna`。

固定主力时在 `config.local.json` 填 `{"providers":{"codex":{"main":"gpt-6.1-sol"}}}`。删掉该项就恢复自动。旧版升级和备份见 [README](../README.md#从旧版升级)。

- 路由离线运行，不启动 Codex。从 `$CODEX_HOME/models_cache.json`（默认 `~/.codex/models_cache.json`）只取 `models[]` 的 `slug` 和 `visibility`。只选 `list` 且全名符合 `gpt-数字版本-系列` 的项。按段比较数字，6.10 高于 6.9，6 和 6.0 相等。可见性不保证账号能调用。价格和额度消耗可能变化，脚本只比较版本，不判断质量。
- 跳过缺少 `slug` 或 `visibility` 的条目。`models` 不是数组或没有有效条目时，列表结构无效。文件缺失、损坏、结构无效或系列缺失时，选到对应档位才返回 `HOLD MODEL_LIST_UNAVAILABLE`。运行一次 `codex debug models` 让 Codex 更新列表后重跑。仍没有就更新 Codex 或写确切名字。固定配置、只用 Claude 和复用脚本的路由都跳过列表。
- `requestedModel` 接受实际名字和配置原值。自动主力和轻档保留同系列可见旧版的原名。自动顶档只用最新一代。指定旧版即使有入口证据也返回 `HOLD MODEL_UNSUPPORTED`。要用旧版，在 `config.local.json` 的 `providers.codex.top` 写确切名字，仍按顶档规则派发。列表读不了时，无法确认的请求返回 `MODEL_LIST_UNAVAILABLE`。其他未匹配的请求返回 `MODEL_UNSUPPORTED`。
- 启用档位的原值和解析后的名字分别查重，重复就返回 `CONFIG_INVALID`。

## 额度三档与回落

百分数表示已用比例，h5 是 5 小时窗口，d7 是 7 天窗口。判定先看 red，再看 yellow，否则 green。

| 档位 | 进入条件 | 新任务安排 |
|---|---|---|
| green | 5h < 60% 且 7d < 70% | 正常分工 |
| yellow | 5h ≥ 60% 或 7d ≥ 70%，且未达 red | 低/中风险按偏好选主力，见下文。顶档须满足入口且仅高风险放行；低/中风险 HOLD |
| red | 5h ≥ 85% 或 7d ≥ 90% | 不接新模型任务，保留在手任务；高风险或指定模型等待 |
| unknown | 无有效数据 | 不猜 green；可用另一家已知主力时按规则安排，否则 HOLD |

| 上次档位 | 回落条件 |
|---|---|
| yellow 回 green | 5h < 50% 且 7d < 60% |
| red 回 yellow | 5h < 75% 且 7d < 80% |

有 previous 时使用滞回；恰好等于回落阈值不回落。red 先回 yellow；下次由调用者携带该结果，再判断是否回 green。脚本不记上次档位。

只在任务边界查看额度。一个任务从开始到验收用同一执行者；高风险不因额度降档、不跨供应商。低/中风险改派也须有明确验收、可验证且能力匹配，简短交接目标、已完成、剩余工作和验收，不交整段历史。确实遇到额度耗尽时停下处理，不能趁机静默改派。

## 输入、决策顺序与命令

用用户查看后提供的档位，或显式提供 usage 文件。脚本不联网，不读取凭据或自动抓取额度。模型列表的读取范围见上文。无数据、旧快照或无法确认新鲜度时按 unknown；文件数值不合法或缺失也是 unknown。建议只使用任务边界刚查看的数据。usage 格式：

```json
{
  "claude": { "h5": 35, "d7": 20, "previous": "green" },
  "codex": { "h5": 60, "d7": 30, "previous": "yellow" }
}
```

previous 可省略；合法值 green、yellow、red。每家还可写两个预测字段：`d7ResetsAt`（7 天窗口重置时间，带时区的 ISO 字符串或 epoch 秒）和 `plan`（订阅等级，1–40 个 `A-Za-z0-9_.-`）。不合规只当没有预测数据，不影响档位。命令行 `--claude` / `--codex` 优先于文件，直接指定最终档位。

```sh
node scripts/route.cjs examples/card.json --usage usage.json --claude green --json
```

顺序是：卡结构 → 配置 → 只用一家时检查 manager → 既有脚本 → 指定模型 → 顶档入口与额度限制（green 放行；yellow 仅高风险放行，低/中风险 HOLD TOP_TIER_UNAVAILABLE；red/unknown HOLD）→ 高风险主力 → 低/中风险主力额度选择。指定顶档也须通过顶档限制；配置缺字段或非法为 HOLD CONFIG_INVALID。

低/中风险主力看任务卡的 `providerPreference`，没写就看 `workerPreference`：

- `codex` / `claude`：这一家 green 或 yellow 就用它，red 或 unknown 时用可用的另一家。
- `auto`：先选 green，再选 yellow。两家同档时比较预计到 7 天窗口重置时用到多少（已用 + 每天消耗 × 剩余天数），取较低的一家；相差不到 10 点或任一家数据不足用 Codex。
- 两家均 red/unknown 就 HOLD。

消耗速度：近 7 天记录跨度满 2 天时按记录算。相邻记录的重置时间相差超过 1 天才算换了窗口，加上新值；同一窗口内只累计超过已见最高值的部分。任一条缺重置时间时，下降超过 1 点视为重置，只计重置后的用量，不超过 1 点当抖动。记录不足时，窗口已过 1 天时用已用 ÷ 已过天数；再不够算数据不足。`plan` 变化后只用变化之后的记录；这些记录跨度不足 2 天时仍按本周已用 ÷ 已过天数估算。

usage 文件的修改时间就是读数时间（晚于现在按现在），速度跨度和剩余天数都按它算；每次把刚查到的数写进文件，两家一起更新。按当前时间重置时间已过去超过 5 分钟的一家没有预测数据。命令行带 `--usage` 时向 skill 根目录的 `usage-history.jsonl` 追加读数时间（已有同一时间就不追加）和每家的 `d7`、`d7ResetsAt`、`plan`，保留 14 天、最多 2000 行。手动指定档位的一家不记录，也没有预测数据。读写失败不影响路由。

高风险仅用 highRiskWorker 主力，red/unknown 就 HOLD；卡上的 `providerPreference` 忽略并在 reason 里说明。

卡结构错返回 CARD_INVALID，未知模型返回 MODEL_UNSUPPORTED，指定模型不可用返回 REQUESTED_MODEL_UNAVAILABLE，顶档缺证据返回 TOP_TIER_NOT_JUSTIFIED，顶档不可用返回 TOP_TIER_UNAVAILABLE，高风险等待返回 HIGH_RISK_WAIT，其余不可用返回 NO_WORKER_AVAILABLE。requestedModel 为主力却同时 tier=top 也是卡冲突。既有脚本优先于模型要求和额度，但仍须合法任务卡与配置。

READY 退出码 0，HOLD 退出码 2，用法错误、文件无法读取或 JSON 语法错误退出码 1。`--json` 的决策结果含 status、code、provider、model、reason、next、usage，按偏好选主力时另有 usagePreference（mode、source、basis）；脚本路径还含 executor=script，provider=script、model=null。脚本不验证 existingScript 是否存在或安全，经理须核对后执行。

config 的 `use` 可选 both / claude / codex，缺省为 both。两个文件都没有 `use` 表示还没问过用哪几家，写了（包括 both）就不再问；`start` 可选 ask / auto / manual，缺省为 ask，只决定何时启用，不影响路由，其他值 HOLD CONFIG_INVALID；`light` 可选，没填视为没有轻档。thresholds 含 yellow、red、yellowRecovery、redRecovery，每项含 h5/d7。各窗口须满足 yellowRecovery < yellow ≤ redRecovery < red，数值限 0–100；启用的模型名（含填了的 `light`）须非空、无空白且互不重复，只用一家时只检查这一家。workerPreference 可选 auto/codex/claude，highRiskWorker 仅 claude/codex，只用一家时都忽略。修改配置后运行 `node --test scripts/test-route.cjs`。
