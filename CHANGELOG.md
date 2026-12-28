# 更新日志

## 中文

### v1.4.0（2026-12-28）

- 新增：`workerPreference` 可填 `auto`。两家同档时按“预计到 7 天窗口重置时用到多少”选较低的一家，相差不到 10 点或数据不足用 Codex。
- 新增：任务卡可选字段 `providerPreference`，只管这一个任务，盖过 `workerPreference`。
- 新增：`--usage` 文件可选字段 `d7ResetsAt` 和 `plan`。旧格式照常能用。
- 新增：带 `--usage` 运行时记录额度历史 `usage-history.jsonl`，只含时间、`d7`、`d7ResetsAt`、`plan`，保留 14 天、最多 2000 行。读数时间取 usage 文件的修改时间，同一份文件反复用不重复记录。
- 新增：READY 的 reason 写明选择依据，`--json` 增加 `usagePreference`。
- 新增：hook 重算时使用同一份历史和读数时间，不写历史。
- 变更：发布的 `config.json` 默认从 `codex` 改为 `auto`。
- 变更：`codex` / `claude` 现在表示尽量多用这一家。首选为 yellow、另一家为 green 时不再改派。
- 升级注意：没改过 `config.json` 的直接 `git pull`。自己写过 `workerPreference` 的保持原设置，yellow 时不再自动改派；想要改派就用 `auto`。改过 `config.json` 的，按 README“从旧版升级”操作，把 `workerPreference` 一起搬到 `config.local.json`。
- 没变：高风险规则、顶档入口、指定模型、只用一家和额度阈值沿用原规则。没有预测数据时，`auto` 的选择和旧版默认的 `codex` 相同。

### v1.3.0（2026-12-28）

- 新增：Codex 的 `latest:<系列>` 从 `$CODEX_HOME/models_cache.json`（默认 `~/.codex/models_cache.json`）选择该系列版本号最高的可见模型。
- 新增：选到自动档位时，列表读不了或找不到该系列就返回 `HOLD MODEL_LIST_UNAVAILABLE`。
- 新增：运行 `node scripts/route.cjs --models` 查看各档配置、解析结果和本机可见的 Codex 模型。
- 新增：Git 忽略的 `config.local.json` 覆盖 `config.json` 的默认值。`providers` 按供应商和档位合并，`thresholds` 按组和窗口合并，其他顶层项整体替换。
- 变更：Codex 主力从 `gpt-6.1-sol` 改为 `latest:sol`。
- 变更：Codex 顶档从 `gpt-6.3-astra` 改为 `latest:astra`。
- 变更：Codex 轻档从 `gpt-6-luna` 改为 `latest:luna`。
- 变更：旧任务卡指定同系列仍可见的旧版主力或轻档时，自动档位按原名派发。
- 变更：自动顶档只用最新一代。指定旧版返回 `HOLD MODEL_UNSUPPORTED`。要用旧版，在 `config.local.json` 的 `providers.codex.top` 写确切名字。
- 修复：选择 `use` 后写入 `config.local.json`，避免对默认文件的本地改动导致 `git pull` 拒绝更新。
- 升级注意：改过 `config.json` 的用户先备份到 skill 目录外，运行 `git restore config.json` 和 `git pull`，再把个人改动从备份抄到 `config.local.json`。
- 没变：固定模型名、Claude 别名、风险规则、顶档入口和额度阈值沿用原规则。

### v1.2.0（2026-12-14）

- 新增：`config.json` 的 `use`，可填 `both`、`claude`、`codex`，缺省为 `both`。发布的 `config.json` 不带这一行：没有 `use` 表示还没问过用哪几家，已有（包括 `both`）就不再问。只用一家时，路由只看这一家的额度和模型，另一家的模型名可以不填，`workerPreference` 和 `highRiskWorker` 不再起作用。
- 新增：每家可选的 `light`（轻档），默认 `haiku` 和 `gpt-6-luna`。只用一家时，低风险的机械和实施任务用轻档，没填就用主力。两家都用时，只有 `requestedModel` 明确指定才会用。
- 新增：只用一家时，中风险和低风险的规划、复核用主力，高风险直接用顶档，不降档，不需要顶档入口证据。写了 `tier=top` 的低/中风险卡仍须满足两个入口。指定另一家的模型会 HOLD MODEL_UNSUPPORTED，`manager` 写另一家会 HOLD CARD_INVALID。
- 新增：只用一家时的经理、复核、独立方案和派发写法（`references/policy.md`）。`config.json` 没有 `use` 时，SKILL.md 让经理问一次你用哪几家，再写入 `use`。
- 新增：README“只用一个也行”，附 Codex 和 Claude 各一个真实运行的例子。
- 新增：hook 在只用一家时不要求另一家。缺 READY 的提示里，示例命令用这一家的额度参数，卡里 `manager` 写另一家会拒绝写入。
- 新增：`config.json` 的 `start`，可填 `ask`、`auto`、`manual`，缺省为 `ask`。普通聊天、问答和单步小改不启用也不问；大任务按设置启用，用户当次说的话优先。其他值返回 CONFIG_INVALID，`start` 不影响路由结果。
- 新增：SKILL.md 第 0 节（先读设置）和“用户自己的规则优先”一节，`references/policy.md` 同步。skill 不改回答长短、语气、格式，不覆盖用户已有的规则和权限，冲突时按用户的。
- 变更：默认从“遇到大任务自动触发”变为“先问一次”。想要以前的效果，设 `"start": "auto"`。
- 变更：删掉“先说明正在使用此 skill”；末行“本次：……”的执行说明改为默认不写，用户或团队明确要求才写。
- 说明：hook 只在用户手动启用的项目里生效，不读 `start`。文档写明了如何关闭。
- 变更：`examples/card.json` 去掉 `manager`，改成只用 Codex 或只用 Claude 后也能直接运行。
- 变更：测试自己构造配置，改了 `use` 之后跑 `node --test` 也能通过。配置报错不再写死“四个”模型名。
- 升级注意：旧 `config.json` 不用改。没有 `use` 和 `light` 时，行为和 v1.1.0 一致。想只用一家，在 `config.json` 里加一行 `"use": "codex"` 或 `"use": "claude"`。
- 没变：额度阈值、两个顶档入口、两家都用时的选择规则。

### v1.1.0（2026-12-13）

- 变更：Codex 顶档默认名称从 `gpt-6-astra` 改为 `gpt-6.3-astra`。其他三个名字没变。
- 变更：顶档只放最新一代里最高的模型，旧一代不作备用。经理的模型单独选，不跟着顶档换。
- 修复：测试文件写死了模型名，按说明改了 `config.json` 后跑测试会失败。现在测试从 `config.json` 读取名字。
- 变更：`references/models.md` 不再写具体模型名，换模型只改 `config.json`。
- 新增：README 的“换新模型”和升级步骤；本更新日志。
- 升级注意：任务卡里写了 `requestedModel: gpt-6-astra` 的，要改成新名字，或在 `config.json` 里改回。本机 Codex 不支持 6.3 的，先更新 Codex 或改回旧名字。
- 没变：路由脚本、额度阈值、两个顶档入口、hook。

### v1.0.0（2026-12-12）

- 第一个版本：任务卡、派发、复核、需求记录、输入分类、交接、可选 hook。

## English

### v1.4.0 (2026-12-28)

- Added: `workerPreference` accepts `auto`. When both sides share a level, it picks the one expected to have used less when its 7-day window resets. Codex wins within 10 points or with missing data.
- Added: An optional task card field, `providerPreference`, which applies to that task only and overrides `workerPreference`.
- Added: Optional `d7ResetsAt` and `plan` fields in the `--usage` file. The old format still works.
- Added: A run with `--usage` records `usage-history.jsonl` with the time, `d7`, `d7ResetsAt` and `plan`, kept for 14 days, up to 2000 lines. The reading time is the usage file's modification time, so reusing one file records nothing twice.
- Added: The READY reason states why the side was picked, and `--json` adds `usagePreference`.
- Added: The hook repeats the decision with the same history and reading time, and writes no history.
- Changed: The shipped `config.json` default went from `codex` to `auto`.
- Changed: `codex` and `claude` now mean "use this side as much as possible". A yellow preferred side no longer hands the task to a green one.
- Upgrade note: If you never edited `config.json`, just run `git pull`. A `workerPreference` you set yourself is kept, but yellow no longer moves the task. Use `auto` if you want that. If you edited `config.json`, follow "Upgrade from an older version" in the README and move `workerPreference` to `config.local.json` with your other changes.
- Unchanged: High-risk rules, top-tier entry, requested models, one-provider mode and usage thresholds. Without projection data, `auto` picks the same side as the old `codex` default.

### v1.3.0 (2026-12-28)

- Added: Codex `latest:<family>` selects the highest visible version in that family from `$CODEX_HOME/models_cache.json` (default `~/.codex/models_cache.json`).
- Added: An automatic slot returns `HOLD MODEL_LIST_UNAVAILABLE` if the router cannot read the list or find the family.
- Added: Run `node scripts/route.cjs --models` to see configured slots, resolved names and visible Codex models.
- Added: Git ignores `config.local.json`. Its values override `config.json` by provider and slot for `providers` and by group and window for `thresholds`. Other top-level keys replace the whole value.
- Changed: The Codex main default changed from `gpt-6.1-sol` to `latest:sol`.
- Changed: The Codex top default changed from `gpt-6.3-astra` to `latest:astra`.
- Changed: The Codex light default changed from `gpt-6-luna` to `latest:luna`.
- Changed: Automatic main and light slots honor older cards that name a visible older version in the same family.
- Changed: The automatic top slot uses only the latest version. Older requests return `HOLD MODEL_UNSUPPORTED`. To pin an older version, set `providers.codex.top` in `config.local.json` to its exact name.
- Fixed: Saving `use` in `config.local.json` prevents local edits to the defaults from blocking `git pull`.
- Upgrade note: If you edited `config.json`, back it up outside the skill folder. Run `git restore config.json`, then `git pull`. Copy personal settings from the backup into `config.local.json`.
- Unchanged: Fixed model names, Claude aliases, risk rules, top-tier entry requirements and usage thresholds.

### v1.2.0 (2026-12-14)

- Added: `use` in `config.json`, with values `both`, `claude` or `codex`. The default is `both`. The shipped `config.json` has no such line: a missing `use` means the question has not been asked yet, and an existing one (including `both`) is never asked again. With one provider, the router checks only that provider's usage and models. The other provider's model names can stay empty, and `workerPreference` and `highRiskWorker` are ignored.
- Added: an optional `light` tier per provider, defaulting to `haiku` and `gpt-6-luna`. With one provider, low-risk mechanical and implementation tasks use light, or main when light is empty. With both providers, light is used only when `requestedModel` names it.
- Added: with one provider, medium risk and low-risk planning or review use main. High risk goes straight to top, is never downgraded and needs no top-tier entry evidence. A low or medium card with `tier=top` still needs one of the two entries. A model from the other provider returns HOLD MODEL_UNSUPPORTED, and a `manager` naming the other provider returns HOLD CARD_INVALID.
- Added: how the manager, reviews, independent plans and dispatch work with one provider (`references/policy.md`). When `config.json` has no `use`, SKILL.md has the manager ask once which providers you use, then write `use`.
- Added: the README section "One provider is enough", with one real run each for Codex only and Claude only.
- Added: the hook does not require the other provider when only one is enabled. The example command in the missing-READY message uses that provider's usage option, and a card whose `manager` names the other provider is rejected.
- Added: `start` in `config.json`, with values `ask`, `auto` or `manual`. The default is `ask`. Ordinary chat, questions and one-step edits never start the skill and never trigger a question. A large task starts according to the setting, and what the user says in the moment wins. Other values return CONFIG_INVALID, and `start` does not affect routing.
- Added: section 0 in SKILL.md (read the settings first) and a section "The user's own rules come first", mirrored in `references/policy.md`. The skill does not change answer length, tone or format, does not override the user's own rules and permissions, and yields on conflict.
- Changed: the default moves from "trigger automatically on a large task" to "ask once". To get the earlier behavior, set `"start": "auto"`.
- Changed: removed "state that this skill is in use". The closing "本次: ..." executor line is now off by default and written only when the user or team asks for it.
- Note: the hook applies only in projects where the user enabled it and does not read `start`. The docs say how to turn it off.
- Changed: `examples/card.json` no longer sets `manager`, so it runs unchanged after switching to Codex only or Claude only.
- Changed: tests build their own config, so `node --test` passes after you edit `use`. Config errors no longer hardcode "four" model names.
- Upgrade note: an old `config.json` needs no change. Without `use` and `light` it behaves as in v1.1.0. To use one provider, add one line to `config.json`: `"use": "codex"` or `"use": "claude"`.
- Unchanged: the usage thresholds, the two top-tier entry points and the selection rules when both providers are used.

### v1.1.0 (2026-12-13)

- Changed: the default Codex top name from `gpt-6-astra` to `gpt-6.3-astra`. The other three names are unchanged.
- Changed: top uses only the highest model in the latest generation. Older generations are not fallbacks. The manager's model is selected separately and does not follow top changes.
- Fixed: tests used hardcoded model names and failed after users changed `config.json` as instructed. Tests now read the names from `config.json`.
- Changed: `references/models.md` no longer lists specific model names. Model changes only require editing `config.json`.
- Added: README instructions for switching models and upgrading; this changelog.
- Upgrade note: cards with `requestedModel: gpt-6-astra` need the new name, or the old name restored in `config.json`. If local Codex does not support 6.3, update Codex first or restore the old name.
- Unchanged: the router, usage thresholds and two top-tier entry points, and the hook.

### v1.0.0 (2026-12-12)

- First release: task cards, dispatch, review, requirement records, input classification, handoffs and an optional hook.
