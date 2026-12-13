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
| Who it is for | Claude Code or Codex on their own | Claude Code or Codex inside Nimbalyst |
| Prerequisites | Claude Code or Codex, Node 18+ | Nimbalyst installed first, plus the same |
| Opening questions and requirement record | Asks about preferences once, writes no record file | After the answers, saves the requirements to `nimbalyst-local/project-brief.json` |
| Input classification and session handoff | Handles each message by type, keeps no record file | Classifies each input first and writes a handoff file at the end of a phase |
| Blocking hook | None | Optional, Claude Code only, off by default |
| Install folder name | manager-worker-policy | manager-worker-policy-nimbalyst |

## What it does

- Splits a large task into task cards with a goal, inputs, outputs, acceptance checks and stop conditions.
- Suggests Claude or Codex from the task risk and the usage levels you enter. High-risk tasks never drop to a weaker tier.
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

## How to use it

You can say things like this to the AI:

- "Act as manager on this task. Ask me the questions that affect planning, then split it into task cards."
- "This is a supplement. Continue the original task."
- "Plan the models by usage: Claude green, Codex yellow. Do not downgrade high-risk work."
- "Have another model review this change read-only. Rate problems high, medium or low."
- "This phase is done. Write a handoff."

The rules and field details are in [SKILL.md](SKILL.md) and the [Nimbalyst conventions](references/nimbalyst.md).

Try the router from the skill root. The output below comes from a real run. It only decides who can take the task, and it does not create the files described in the example card:

```sh
node scripts/route.cjs examples/nimbalyst/task-card.json --codex green
```

```text
READY codex gpt-6.1-sol | 低/中风险使用首选主力。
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

1. Run `codex debug models` to see which models your local Codex supports. The output is JSON, and `slug` is the model name. This was checked with codex-cli 0.177.4. If the model is missing, update Codex first. Claude aliases such as `sonnet` and `opus` follow the version selected by the host and usually need no change.
2. Open `config.json` in the skill folder and edit the matching name. Each slot takes one name, with no fallback list.

   | Setting | Tier |
   |---|---|
   | `providers.claude.main` | Main |
   | `providers.claude.top` | Top |
   | `providers.codex.main` | Main |
   | `providers.codex.top` | Top |

   Change only the names in the `providers` section. Keep the rest of the file as it is.

   For example, to switch Codex top from `gpt-6-astra` to `gpt-6.3-astra`, use this providers section:

   ```json
   {
     "providers": {
       "claude": { "main": "sonnet", "top": "opus" },
       "codex": { "main": "gpt-6.1-sol", "top": "gpt-6.3-astra" }
     }
   }
   ```

3. Run the tests: `node --test scripts/test-route.cjs`.
4. Check the selected model: `node scripts/route.cjs examples/card.json --codex green`. This example card selects Codex main. To select top, use a card that meets a top-tier entry condition.
5. To switch back, restore the old name and run the tests again.

- The four names must be distinct and contain no spaces.
- An old task card whose `requestedModel` names the replaced model returns `HOLD MODEL_UNSUPPORTED`. Update the name in the card too.
- Choose the manager's model yourself in Claude Code or Codex. `config.json` does not control it. Changing top does not require changing the manager.

The script does not call models. Passing tests do not prove that your account can use the model.

### Upgrade from an older version

For a git install, follow these steps in the skill folder:

1. If you edited `config.json`, copy it outside the skill folder as a backup, then run `git checkout -- config.json` to restore it. Skip this step if you have not edited it.
2. Run `git pull`.
3. Compare with the backup and reapply your changes to the new `config.json`.
4. Run `node --test scripts/test-route.cjs`.

For a zip install, back up `config.json` first, download the latest release and overwrite the files, then follow steps 3 and 4.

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
- You supply the usage levels, and the script does not update them.
- The script reads no account credentials and makes no network calls. You track how often you used a top-tier model. Authorization stays with you and the host.
- By default the hook keeps its state in `.manager-worker-policy/state` under your home folder. It holds hashes, identifiers, times, task card paths and dispatch results, with no question or answer text.
- If information is missing or the chosen provider's usage is unknown, the script returns HOLD with the next step. It does not guess.
- The router covers Claude and Codex only.
- Model names go stale. The defaults come from the author's December 2026 setup and do not mean your host supports them. Check before dispatching.
- No controlled experiment was run, so there is no claim about tokens saved or quality gained.
- `nimbalyst-local/` is a folder name this skill chose for itself.
- READY means dispatchable. The host performs model calls, file edits and publishing. This skill grants no permission to push, publish, spend money or delete.

## Customize and test

Edit the model names, workerPreference, highRiskWorker and thresholds in [config.json](config.json). Models and reasoning effort are chosen separately. Details are in the [model guide](references/models.md). For model changes, see [Switch to a new model](#switch-to-a-new-model).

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
