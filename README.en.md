# manager-worker-policy-nimbalyst

[中文](README.md)

A manager and worker skill for Claude Code and Codex, built for use inside [Nimbalyst](https://nimbalyst.com/). It splits a large task into task cards, suggests which model should take each one, and checks the result against the real files and tests. It also records requirements, classifies each input and writes a handoff when the session changes.

## Install Nimbalyst first

This skill is meant to run inside Nimbalyst. Install these first:

- Nimbalyst: an open source desktop workspace for running coding agents such as Claude Code and Codex. MIT license, with macOS, Windows and Linux builds.
- Claude Code or Codex, at least one.
- Node 18+. No dependencies to install.

Links:

- [Website](https://nimbalyst.com/)
- [GitHub](https://github.com/nimbalyst/nimbalyst)
- [Download page](https://github.com/nimbalyst/nimbalyst/releases/latest)

This skill is third-party work and has no affiliation with the official Nimbalyst project.

If you do not use Nimbalyst, install the [general version](https://github.com/rxxldq/manager-worker-policy).

## How it differs from the general version

Pick one of the two skills. You do not need both.

| | General version | Nimbalyst version |
|---|---|---|
| Who it is for | Claude Code, Codex or both, outside Nimbalyst | Claude Code or Codex inside Nimbalyst |
| Prerequisites | Claude Code or Codex, Node 18+ | Nimbalyst installed first, plus the same |
| Opening questions and requirement record | Asks about preferences once, writes no record file | After the answers, saves the requirements to `nimbalyst-local/project-brief.json` |
| Input classification and session handoff | Handles each message by type, keeps no record file | Classifies each input first and writes a handoff file at the end of a phase |
| Blocking hook | None | Optional, Claude Code only, off by default |
| Install folder name | manager-worker-policy | manager-worker-policy-nimbalyst |

## What it does

- Splits a large task into task cards with a goal, inputs, outputs, acceptance checks and stop conditions.
- Suggests Claude or Codex from the task risk and the usage levels you enter. High-risk tasks never drop to a weaker tier.
- Works with both providers or just one. With one, the light, main and top models of that provider split the work by risk.
- Asks the preferences that affect planning at the start, then saves the answers and a requirement summary under `nimbalyst-local/`.
- Classifies each input first: new requirement, supplement, correction, continuation, question, status, notification or cancel. Supplements and corrections in the same phase reuse the same worker.
- Sends the result to another model for a read-only review. Findings are rated high, medium or low, with at most two rounds. A finding blocks delivery only when it is rated high.
- Writes a handoff file at the end of a phase, so a new session or a new manager can pick up from it.
- Optional: a Claude Code project hook that checks the process was followed.

## Install the skill

The repository root is the skill folder. Install Nimbalyst first, then the Claude Code or Codex you plan to use.

Claude Code, Windows PowerShell:

```powershell
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git (Join-Path $HOME '.claude/skills/manager-worker-policy-nimbalyst')
```

Claude Code, macOS / Linux:

```sh
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git ~/.claude/skills/manager-worker-policy-nimbalyst
```

Codex, Windows PowerShell:

```powershell
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git (Join-Path $HOME '.codex/skills/manager-worker-policy-nimbalyst')
```

Codex, macOS / Linux:

```sh
git clone https://github.com/rxxldq/manager-worker-policy-nimbalyst.git ~/.codex/skills/manager-worker-policy-nimbalyst
```

Without git, download the [latest release](https://github.com/rxxldq/manager-worker-policy-nimbalyst/releases/latest), or choose Code, then Download ZIP on the GitHub page. Unzip it, name the folder manager-worker-policy-nimbalyst and put it in the matching skills folder. Check that SKILL.md sits directly inside that folder, with no extra folder of the same name around it. Then open a new session so the host loads the skill.

## Enable the blocking hook (optional)

The hook is a Claude Code project hook and is off by default. Codex has no equivalent block, so it relies on the written rules in the skill. Enable it in a specific project, not in your home folder.

Run this in the skill root:

```sh
node scripts/setup.cjs <project folder>
```

It only prints two JSON blocks to the screen, separated by a blank line. It writes no files and changes no global settings.

- The first block gives the path and content of the project enable file. You create `nimbalyst-local/manager-policy.json` in your project yourself:

```json
{
  "schemaVersion": 1,
  "enabled": true
}
```

- The second block is `{"hooks": {...}}`. Merge it into that project's `.claude/settings.local.json` and keep the settings and hooks already there. It has one entry each for SessionStart, UserPromptSubmit, PreToolUse and PostToolUse. Every command points to `scripts/hook.cjs` in this skill, by absolute path.

After merging, open a new session so the host loads it.

To turn it off:

- Set `enabled` to `false` in `manager-policy.json`.
- Or remove the four hook entries from `.claude/settings.local.json`.
- Deleting the enable file also stops the checks.

Turning it off is up to you. The hook blocks the manager from changing the enable file with the editing tools.

It blocks:

- Any tool other than the read-only and process tools, while no real answers are recorded or the requirement record is invalid.
- The same tools, while the current turn has no valid READY receipt from the router.
- Task cards and requirement records that fail validation.
- In worker mode, the manager writing files outside `nimbalyst-local/` with the editing tools.

Process files such as handoffs, task cards and requirement records can be written as usual, as long as their format is valid. A handoff file may only be written under `nimbalyst-local/handoff/`.

It does not block:

- Read-only and process tools: Read, Glob, Grep, Skill, ToolSearch, TodoWrite, plan mode and the question tools.
- Actions by subagents.
- Anything in a project with no enable file, or with `enabled` set to `false`.

It does not read the meaning of a message. It cannot prove that a model was called or that a review took place. Shell commands and manual steps can still get around it. The host's own permissions still apply, and the hook adds no permission to push, publish, spend money or delete.

## When it starts

The manager and worker split applies to large tasks only. Ordinary chat, questions and one-step edits never start it and never trigger a question. The manager checks `start` in `config.local.json` first, then in `config.json` if missing. It controls what happens on a large task:

- `ask`: the default, also used when the line is missing. On a large task it asks once, "Split this task between a manager and workers, or should I do it directly?" It asks once per conversation.
- `auto`: starts right away and says so in one sentence. You can say "do it directly" at any time to leave.
- `manual`: starts only when you ask for it, for example "split this up" or "act as manager".

For automatic startup, create `config.local.json` in the skill folder with `{"start":"auto"}`. If it exists, change only that entry. What you say in the moment wins over the setting. Saying "split this up" starts it without another question, and saying "do it directly" keeps it off for the rest of the conversation.

It does not change your answer style, and it does not override your own CLAUDE.md, AGENTS.md, project rules or permissions. If they conflict, yours win.

The optional hook applies only in projects where you enabled it. It does not read `start` and cannot understand "do it directly". To stop it from blocking ordinary conversation, set `enabled` to `false` in the project file, or remove the hook entries for that project.

## One provider is enough

Both providers are on by default. For Codex alone, put this in `config.local.json`. If you already have settings there, change only `use`:

```json
{"use": "codex"}
```

`use` takes `both`, `claude` or `codex`. If both files omit `use`, the manager asks which providers you use and saves the answer in `config.local.json`. Once it is there, nothing is asked again, and `"use": "both"` is a valid answer. With one provider:

- The router checks only that provider's usage and models. The other provider's model names can stay empty, and `workerPreference` and `highRiskWorker` are ignored.
- The model in your current session is the manager. It plans, dispatches and accepts. The workers are other models from the same provider.
- Reviews and independent plans also use a different model from the same provider. The same model reviews only when no other model is available, and the report says so.
- The `manager` field of a task card can be left out. Naming the other provider returns HOLD.
- Projects with the hook enabled follow the same rule: the example command in the missing-READY message uses this provider's usage option.

The settings used for each risk level. Replace `<provider>` with `claude` or `codex`:

| Risk | Tier used | Setting |
|---|---|---|
| Low risk, mechanical or implementation tasks | Light | `providers.<provider>.light`, or main when it is empty |
| Medium risk, and low-risk planning or review | Main | `providers.<provider>.main` |
| High risk | Top, never downgraded, no top-tier entry evidence needed | `providers.<provider>.top` |

Example 1, Codex only. Set `use` to `codex`. You only give the Codex usage level. This is the actual output from 2026-12-28. Model names depend on your local list.

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6-luna | 单家模式（use=codex）：低风险的机械或实施任务使用轻档。
```

With no usage level, the output names only this provider:

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json
```

```text
HOLD NO_WORKER_AVAILABLE: codex 额度为 unknown，暂停新模型任务。 Next: 请用户查看 codex 额度后加 --codex green|yellow|red，或提供有效 --usage 文件。
```

Example 2, Claude only. Put `{"use":"claude"}` in your local file. You only give the Claude usage level:

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --claude green
```

```text
READY claude haiku | 单家模式（use=claude）：低风险的机械或实施任务使用轻档。
```

## Pick the main worker by usage

With both providers on, a preference decides who takes low and medium risk tasks. The default is `auto`. Say one of these to the AI and the manager saves it in `config.local.json`.

| What you say | Value | How it picks |
|---|---|---|
| Use Codex as much as possible | `codex` | Codex while it is green or yellow. The other side when it is red or unknown |
| Use Claude as much as possible | `claude` | Claude while it is green or yellow. The other side when it is red or unknown |
| Adjust by usage | `auto` | Green first, then yellow. When both share a level, the side expected to have used less when its 7-day window resets. Codex when they are within 10 points or data is missing |

You can also write it in `config.local.json` yourself:

```json
{"workerPreference": "claude"}
```

For a single task, say "use Claude for this one". The manager writes `"providerPreference": "claude"` on the task card, which overrides the setting. The preference has no effect on high-risk tasks, a requested model, the top tier, an existing script, or a one-provider setup. With the hook enabled, the manager may be blocked from writing `config.local.json`. You can edit it yourself or use `providerPreference` for a single task. The manager also can't write `usage.json` until it gets `READY` for the current turn. Update the file yourself or set the levels manually with `--claude` / `--codex`. With only manual levels, the router has no projections, so `auto` picks Codex when the levels match.

The two subscriptions can differ in size. The projection is the percentage used plus the percentage points burned per day times the days left, and each side is projected from its own percentage and speed. The router does not compare absolute amounts and has no table of plan multipliers. The speed comes from the records of the last 7 days once they span 2 days. Reset times more than a day apart mean a new window. Within one window only usage above the highest reading counts. Before that, it is the used percentage divided by the days elapsed, once the current window is 1 day old. Anything less counts as missing data. After you change subscriptions, update `plan`: older records no longer count toward the speed. Until the new records span 2 days, the estimate is still the used percentage divided by the days elapsed, which includes usage from before the change.

The projection needs two optional fields in the `--usage` file:

```json
{
  "claude": {"h5": 35, "d7": 40, "d7ResetsAt": "2026-12-31T08:00:00+08:00", "plan": "max-20x"},
  "codex": {"h5": 20, "d7": 30, "d7ResetsAt": 1798704000, "plan": "plus"}
}
```

`d7ResetsAt` is when the 7-day window resets, as an ISO string with a time zone or as epoch seconds. `plan` is a short subscription label of 1 to 40 letters, digits, `_`, `.` or `-`. A missing or malformed value only removes the projection. The level is judged as before. A side whose `d7ResetsAt` passed more than 5 minutes ago also gets no projection.

Each time, write the numbers you just checked into the usage file and update both sides together. The script takes the file's modification time as the reading time, so reusing one file records nothing twice. A run with `--usage` appends one line to `usage-history.jsonl` in the skill root. It holds the reading time and each side's `d7`, `d7ResetsAt` and `plan`, with no task content, paths or account details. Lines are kept for 14 days, up to 2000, and Git ignores the file. Delete it to clear the history. A side whose level you set with `--claude` / `--codex` is not recorded and gets no projection.

## How to use it

You can say things like this to the AI:

- "Act as manager on this task. Ask me the questions that affect planning, then split it into task cards."
- "This is a supplement. Continue the original task."
- "Plan the models by usage: Claude green, Codex yellow. Do not downgrade high-risk work."
- "Have another model review this change read-only. Rate problems high, medium or low."
- "This phase is done. Write a handoff."

The rules and field details are in [SKILL.md](SKILL.md) and the [Nimbalyst conventions](references/nimbalyst.md).

Try the router from the skill root. This is the actual output with the defaults on 2026-12-28. The local list gave `gpt-6.2-sol` for main, `gpt-6.3-astra` for top and `gpt-6-luna` for light. Names depend on your local list. It only decides who can take the task, and it does not create the files described in the example card:

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6.2-sol | 低/中风险使用主力。用量偏好 auto：Codex 为 green，Claude 为 unknown，用 Codex。
```

Fill in your own task with the [task card guide](references/task-card.md).

- You read your usage yourself and enter it. If you give nothing, it counts as unknown.
- `--usage usage.json` takes percentages.
- `--claude` / `--codex` overrides the final level for one side.
- `--json` returns structured output.
- Handle HOLD by following Next.
- READY means the task can be dispatched. It does not mean a model was called or the work was accepted.

For Codex, keep `--sandbox workspace-write`, use `--sandbox read-only` for read-only review, and pass the task text on standard input. On the Claude side, use the host's own subagents. Models, thresholds and exit codes are in the [model guide](references/models.md).

## Switch to a new model

By default the router picks the highest visible version in each Codex family. Once Codex updates the local list, the next routing decision uses the new version. A task keeps its model until it ends. You usually need no edits. Run this from the skill folder to see each slot and all visible Codex names:

```sh
node scripts/route.cjs --models
```

To pin the Codex main model, put its exact name in `config.local.json`:

```json
{"providers": {"codex": {"main": "gpt-6.1-sol"}}}
```

Remove that entry to restore automatic selection. For a new family, change the part after `latest:` to its name in lowercase letters and digits. The defaults for main, top and light are `latest:sol`, `latest:astra` and `latest:luna`. Each slot takes one name with no fallback list. Enabled names must contain no whitespace and must be distinct before and after resolution.

A card can set `requestedModel` to the configured value or the resolved name. Automatic main and light slots keep the exact name of an older visible version in the same family. The automatic top slot uses only the latest version. An older request returns `HOLD MODEL_UNSUPPORTED`. To use that version, set `providers.codex.top` in `config.local.json` to its exact name. Claude aliases such as `sonnet` and `opus` follow the host. Choose the manager's model in the host separately.

### Upgrade from an older version

If you installed with Git and edited `config.json`, back it up outside the skill folder and run `git restore config.json`. Run `git pull`, then copy your changes from the backup into `config.local.json` beside the defaults. On future upgrades, just pull. Leave out old Codex names to get automatic updates.

For a zip install, back up your settings and keep `config.local.json` when overwriting the files. Move any old edits into that file too. Check the result with `node scripts/route.cjs --models`.

## Where the ideas came from

The ideas on corrections and short rule files come from Lauren Tan (online name poteto):

- The talk [All Code Is Slop (Except Mine)](https://www.youtube.com/watch?v=O_zcc6Xl12g), AI Engineer, 2026-11-14.
- The open source plugin [pstack](https://github.com/cursor/plugins/tree/main/pstack), MIT license.

pstack's [/correct](https://github.com/cursor/plugins/blob/main/pstack/skills/correct/SKILL.md): a repeated mistake gets an architecture fix first, then types and lint, then tests, and a written rule last. When there are already many problems, block only new ones. Delete rules that can no longer be broken. This matches the "turn a correction into a check", "old debt only shrinks" and "keep rule files short" parts here.

[/arena](https://github.com/cursor/plugins/blob/main/pstack/skills/arena/SKILL.md) (several candidates do the same task, then merge) and [/interrogate](https://github.com/cursor/plugins/blob/main/pstack/skills/interrogate/SKILL.md) (a review finding counts only if it can be reproduced) are similar to the independent plan here and to the rule that a finding you cannot explain is left out. They are not sources for this project.

This project is independent work. It has no affiliation with Lauren Tan, Cursor or the official Nimbalyst project.

## Limits

- On 2026-12-12 the hook was tested in the Claude Code 2.1.326 command line. It blocked while no preferences were answered, allowed once the route passed, blocked the manager from editing files in worker mode, and the old approval stopped working after a new turn. The question step used a simulated answer.
- It has not been tested inside the Nimbalyst interface. Try skill loading, the question dialog and the whole flow in a small project first.
- The hook checks structure and bindings in its events. It is not system isolation and not tamper-proof. Codex has no equivalent block.
- The router script checks card structure, entry fields and usage levels. It does not understand the task and cannot stop a manual bypass. The manager still verifies risk, capability, evidence and the hashes of the files under review.
- You or the AI supply the usage levels. The script never reads account usage by itself.
- The `auto` projection assumes the recent speed continues. A sudden change in how you work makes it wrong.
- The router runs offline and never starts Codex. It uses only `slug` and `visibility` from `models[]` in `$CODEX_HOME/models_cache.json` (default `~/.codex/models_cache.json`). It ignores credentials and `identity`. The only record it keeps is the usage history described above. You track how often you used a top-tier model. Authorization stays with you and the host.
- By default the hook keeps its state in `.manager-worker-policy/state` under your home folder. It holds hashes, identifiers, times, task card paths and dispatch results, with no question or answer text.
- If information is missing or the chosen provider's usage is unknown, the script returns HOLD with the next step. It does not guess.
- The router covers Claude and Codex only.
- Codex makes no public guarantee about the local list format. If it changes, affected tasks return `HOLD MODEL_LIST_UNAVAILABLE`. Run `codex debug models` once and retry. If the name is still missing, update Codex or pin a name.
- A visible name does not guarantee account access. Prices and usage costs can change. Automatic selection compares version numbers only. It does not assess quality.
- No controlled experiment was run, so there is no claim about tokens saved or quality gained.
- `nimbalyst-local/` is a folder name this skill chose for itself.
- READY means dispatchable. The host performs model calls, file edits and publishing. This skill grants no permission to push, publish, spend money or delete.

## Customize and test

Put personal settings in `config.local.json` next to [config.json](config.json). Git ignores the local file. Override individual provider slots and threshold windows. Other top-level keys replace the entire value. The router validates `null` like any other value. This example prefers Claude for low and medium risk and sets the five-hour yellow threshold to 65%:

```json
{
  "workerPreference": "claude",
  "thresholds": {"yellow": {"h5": 65}}
}
```

Models and reasoning effort are chosen separately. Details are in the [model guide](references/models.md). For model changes, see [Switch to a new model](#switch-to-a-new-model).

```sh
node --test scripts/test-hook.cjs
node --test scripts/test-route.cjs
node scripts/check-readme.cjs
```

The last command checks both READMEs for banned phrasing and broken relative links.

Other rules are in [policy.md](references/policy.md), [plan-card.md](references/plan-card.md) and [review-card.md](references/review-card.md).

See [CHANGELOG.md](CHANGELOG.md) for release history.

## License

MIT. The full text is in [LICENSE](LICENSE). The review card template is adapted from agent-cast (MIT, https://github.com/KKKKhazix/khazix-skills/tree/main/agent-cast). Its license text is in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
