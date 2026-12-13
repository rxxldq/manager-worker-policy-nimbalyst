'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { decide, levelFor } = require('./route.cjs');
const config = require('../config.json');
const M = {
  claudeMain: config.providers.claude.main, claudeTop: config.providers.claude.top,
  codexMain: config.providers.codex.main, codexTop: config.providers.codex.top
};
const example = require('../examples/card.json');
const clone = value => JSON.parse(JSON.stringify(value));
const card = changes => ({ ...clone(example), ...changes });
const choose = (changes = {}, claude = 'green', codex = 'green', cfg = config) =>
  decide(card(changes), cfg, {}, { claude, codex });
const frozen = { tier: 'top', topTrigger: 'final-review', checksPassed: true, candidateSha256: 'a'.repeat(64) };
const failure = { tier: 'top', topTrigger: 'capability-failure', failureEvidence: '原件齐全、工具正常，主力合理尝试和一次定向修复后仍无法满足边界案例。' };

test('卡结构：逐项列出错误及改法，优先于脚本与额度', () => {
  const answer = decide({ existingScript: 'reuse.cjs' }, config);
  assert.equal(answer.code, 'CARD_INVALID');
  for (const field of ['id', 'goal', 'risk', 'kind', 'inputs', 'outputs', 'acceptance', 'stopConditions']) {
    assert.match(answer.reason, new RegExp(field));
  }
  assert.match(answer.next, /修改/);
  for (const value of [null, [], 'card']) assert.equal(decide(value).code, 'CARD_INVALID');
});

test('必填数组、非空条目、实施输出和各类任务', () => {
  for (const field of ['id', 'goal']) assert.equal(choose({ [field]: ' ' }).code, 'CARD_INVALID');
  for (const field of ['inputs', 'outputs', 'acceptance', 'stopConditions']) {
    for (const value of [null, undefined, 'x', [1], [' ']]) {
      assert.equal(choose({ [field]: value }).code, 'CARD_INVALID', field);
    }
  }
  for (const field of ['acceptance', 'stopConditions', 'outputs']) assert.equal(choose({ [field]: [] }).code, 'CARD_INVALID');
  assert.equal(choose({ inputs: [] }).status, 'READY');
  assert.equal(choose({ kind: 'mechanical', outputs: [] }).code, 'CARD_INVALID');
  for (const kind of ['planning', 'review']) assert.equal(choose({ kind, outputs: [] }).status, 'READY');
  for (const change of [{ risk: 'urgent' }, { kind: 'write' }, { manager: 'other' }, { tier: 'main' },
    { topTrigger: 'other' }, { checksPassed: 'true' }, { requestedModel: '' }]) assert.equal(choose(change).code, 'CARD_INVALID');
  for (const field of ['existingScript', 'requestedModel', 'failureEvidence', 'candidateSha256']) {
    assert.equal(choose({ [field]: 123 }).code, 'CARD_INVALID');
  }
});

test('配置缺失、非法值、重复名称与错序阈值均 HOLD', () => {
  for (const value of [null, {}, []]) assert.equal(choose({}, 'green', 'green', value).code, 'CONFIG_INVALID');
  for (const provider of ['claude', 'codex']) for (const tier of ['main', 'top']) {
    const cfg = clone(config);
    delete cfg.providers[provider][tier];
    assert.equal(choose({}, 'green', 'green', cfg).code, 'CONFIG_INVALID');
    cfg.providers[provider][tier] = 'bad model';
    assert.equal(choose({}, 'green', 'green', cfg).code, 'CONFIG_INVALID');
  }
  for (const field of ['workerPreference', 'highRiskWorker']) {
    const cfg = clone(config);
    cfg[field] = 'other';
    assert.equal(choose({}, 'green', 'green', cfg).code, 'CONFIG_INVALID');
  }
  for (const group of Object.keys(config.thresholds)) for (const window of ['h5', 'd7']) {
    const cfg = clone(config);
    delete cfg.thresholds[group][window];
    assert.equal(choose({}, 'green', 'green', cfg).code, 'CONFIG_INVALID');
    cfg.thresholds[group][window] = 101;
    assert.equal(choose({}, 'green', 'green', cfg).code, 'CONFIG_INVALID');
  }
  const duplicate = clone(config);
  duplicate.providers.codex.main = duplicate.providers.claude.main;
  assert.equal(choose({}, 'green', 'green', duplicate).code, 'CONFIG_INVALID');
  const disorder = clone(config);
  disorder.thresholds.yellow.h5 = disorder.thresholds.red.h5;
  assert.equal(choose({}, 'green', 'green', disorder).code, 'CONFIG_INVALID');
});

test('既有脚本优先于指定模型、顶档、高风险与未知额度，不执行脚本', () => {
  const answer = choose({ existingScript: 'tools/reuse.cjs', requestedModel: 'unsupported', tier: 'top', risk: 'high' }, 'unknown', 'red');
  assert.equal(answer.status, 'READY');
  assert.equal(answer.executor, 'script');
  assert.equal(answer.provider, 'script');
  assert.equal(answer.model, null);
  assert.equal(choose({ existingScript: ' ' }).provider, 'codex');
});

test('指定模型：四个名称、不可替换、主力和顶档冲突', () => {
  assert.equal(choose({ requestedModel: 'unsupported' }).code, 'MODEL_UNSUPPORTED');
  for (const provider of ['claude', 'codex']) {
    for (const tier of ['main', 'top']) {
      const changes = { ...(tier === 'top' ? failure : {}), requestedModel: config.providers[provider][tier] };
      for (const available of ['green', 'yellow']) {
        const answer = choose({ ...changes, ...(tier === 'top' ? { risk: 'high' } : {}) }, available, available);
        assert.equal(answer.provider, provider);
        assert.equal(answer.model, changes.requestedModel);
      }
      for (const unavailable of ['red', 'unknown']) {
        const answer = choose(changes, provider === 'claude' ? unavailable : 'green', provider === 'codex' ? unavailable : 'green');
        assert.equal(answer.code, 'REQUESTED_MODEL_UNAVAILABLE');
        if (unavailable === 'unknown') assert.match(answer.next, new RegExp(`--${provider}`));
      }
    }
  }
  assert.equal(choose({ requestedModel: M.claudeTop }).code, 'TOP_TIER_NOT_JUSTIFIED');
  assert.equal(choose({ requestedModel: M.claudeMain, tier: 'top' }).code, 'CARD_INVALID');
  assert.equal(choose({ requestedModel: M.codexMain, risk: 'high' }).provider, 'codex');
});

test('顶档仅两个入口，冻结检查须布尔通过与 64 位十六进制', () => {
  for (const changes of [{ tier: 'top' }, { ...failure, failureEvidence: '' }, { ...failure, failureEvidence: ' ' },
    { ...frozen, checksPassed: false }, { ...frozen, candidateSha256: '' }, { ...frozen, candidateSha256: 'a'.repeat(63) },
    { ...frozen, candidateSha256: 'g'.repeat(64) }, { ...frozen, candidateSha256: 'a'.repeat(65) }]) {
    assert.equal(choose(changes).code, 'TOP_TIER_NOT_JUSTIFIED');
  }
  for (const changes of [failure, frozen, { ...frozen, candidateSha256: 'ABCDEF01'.repeat(8) }]) {
    assert.equal(choose(changes).model, M.claudeTop);
    assert.equal(choose({ ...changes, manager: undefined }).model, M.claudeTop);
    assert.equal(choose({ ...changes, manager: 'codex' }).model, M.codexTop);
    assert.equal(choose({ ...changes, risk: 'high' }, 'yellow', 'red').status, 'READY');
    for (const level of ['red', 'unknown']) {
      const answer = choose(changes, level, 'green');
      assert.equal(answer.code, 'TOP_TIER_UNAVAILABLE');
      if (level === 'unknown') assert.match(answer.next, /--claude/);
    }
  }
  // Explicit model selects its own provider even when manager names the other.
  assert.equal(choose({ ...frozen, manager: 'claude', requestedModel: M.codexTop }).provider, 'codex');
});

test('顶档 green 放行全部风险，yellow 仅高风险；指定顶档遵守相同限制', () => {
  for (const provider of ['claude', 'codex']) for (const entry of [failure, frozen]) {
    for (const explicit of [false, true]) for (const level of ['green', 'yellow']) {
      for (const risk of ['low', 'medium', 'high']) {
        const changes = { ...entry, risk, manager: provider };
        if (explicit) {
          delete changes.tier;
          changes.manager = provider === 'claude' ? 'codex' : 'claude';
          changes.requestedModel = config.providers[provider].top;
        }
        const answer = choose(changes, provider === 'claude' ? level : 'green', provider === 'codex' ? level : 'green');
        const context = [provider, entry.topTrigger, explicit, level, risk].join(' ');
        if (level === 'green' || risk === 'high') {
          assert.equal(answer.status, 'READY', context);
          assert.equal(answer.code, 'READY', context);
          assert.equal(answer.provider, provider, context);
          assert.equal(answer.model, config.providers[provider].top, context);
          assert.match(answer.reason, new RegExp(level), context);
          if (level === 'yellow') assert.match(answer.reason, /高风险/, context);
          else assert.doesNotMatch(answer.reason, /yellow/, context);
        } else {
          assert.equal(answer.status, 'HOLD', context);
          assert.equal(answer.code, 'TOP_TIER_UNAVAILABLE', context);
          assert.equal(answer.provider, null, context);
          assert.equal(answer.model, null, context);
          assert.match(answer.reason, /yellow.*顶档只留给高风险任务/, context);
          assert.match(answer.next, /green.*任务边界重跑.*或改用主力/, context);
        }
      }
    }
  }
});

test('高风险使用配置指定主力，yellow 放行，red/unknown 等待', () => {
  for (const level of ['green', 'yellow']) assert.equal(choose({ risk: 'high' }, level, 'green').model, M.claudeMain);
  for (const level of ['red', 'unknown']) {
    const answer = choose({ risk: 'high' }, level, 'green');
    assert.equal(answer.code, 'HIGH_RISK_WAIT');
    if (level === 'unknown') assert.match(answer.next, /--claude/);
  }
  const cfg = clone(config);
  cfg.highRiskWorker = 'codex';
  assert.equal(choose({ risk: 'high' }, 'red', 'yellow', cfg).model, M.codexMain);
});

test('低/中风险两家全部额度组合与反向首选', () => {
  const all = ['green', 'yellow', 'red', 'unknown'];
  for (const risk of ['low', 'medium']) for (const preferred of ['claude', 'codex']) {
    const cfg = clone(config);
    cfg.workerPreference = preferred;
    const other = preferred === 'claude' ? 'codex' : 'claude';
    for (const first of all) for (const second of all) {
      const usage = { [preferred]: first, [other]: second };
      const answer = decide(card({ risk }), cfg, {}, usage);
      let expected;
      if (first === 'green') expected = preferred;
      else if (first === 'yellow') expected = second === 'green' ? other : preferred;
      else if (['green', 'yellow'].includes(second)) expected = other;
      else expected = null;
      assert.equal(answer.provider, expected, `${risk} ${preferred} ${first}/${second}`);
      assert.equal(answer.code, expected ? 'READY' : 'NO_WORKER_AVAILABLE');
      if (!expected && (first === 'unknown' || second === 'unknown')) assert.match(answer.next, /查看.*额度后加 --/);
    }
  }
});

test('额度进入阈值：59/60、85、70、90 与百分数边界', () => {
  for (const [h5, d7, expected] of [[0, 0, 'green'], [59, 69, 'green'], [60, 0, 'yellow'],
    [84, 89, 'yellow'], [85, 0, 'red'], [0, 70, 'yellow'], [0, 90, 'red'], [100, 100, 'red']]) {
    assert.equal(levelFor({ h5, d7 }), expected, `${h5}/${d7}`);
  }
  for (const sample of [undefined, {}, null, [], { h5: 1 }, { d7: 1 }, { h5: '35', d7: 20 },
    { h5: -1, d7: 20 }, { h5: 101, d7: 20 }, { h5: NaN, d7: 20 }, { h5: 1, d7: Infinity },
    { h5: 1, d7: -1 }, { h5: 1, d7: 101 }, { h5: 1, d7: 1, previous: 'unknown' }]) {
    assert.equal(levelFor(sample), 'unknown');
  }
});

test('滞回：回落须两窗口都严格低于阈值；red 先回 yellow', () => {
  for (const [h5, d7, expected] of [[49, 59, 'green'], [50, 59, 'yellow'], [49, 60, 'yellow'],
    [59, 69, 'yellow'], [85, 0, 'red'], [0, 90, 'red']]) {
    assert.equal(levelFor({ h5, d7, previous: 'yellow' }), expected);
  }
  for (const [h5, d7, expected] of [[74, 79, 'yellow'], [75, 79, 'red'], [74, 80, 'red'],
    [0, 0, 'yellow'], [85, 0, 'red'], [0, 90, 'red']]) {
    assert.equal(levelFor({ h5, d7, previous: 'red' }), expected);
  }
  assert.equal(levelFor({ h5: 49.99, d7: 59.99, previous: 'yellow' }), 'green');
  assert.equal(levelFor({ h5: 74.99, d7: 79.99, previous: 'red' }), 'yellow');
});

test('使用配置阈值和模型，不修改输入；直接档位优先', () => {
  const cfg = clone(config);
  cfg.thresholds.yellow.h5 = 65;
  cfg.providers.codex.main = 'custom-main';
  const usage = { claude: { h5: 0, d7: 0 }, codex: { h5: 60, d7: 0 } };
  const before = JSON.stringify({ cfg, usage, example });
  assert.equal(decide(example, cfg, usage).model, 'custom-main');
  assert.equal(decide(example, config, usage).provider, 'claude');
  const override = decide(example, config, usage, { codex: 'green' });
  assert.equal(override.provider, 'codex');
  assert.deepEqual(override.usage, { claude: 'green', codex: 'green' });
  assert.equal(decide(example).code, 'NO_WORKER_AVAILABLE');
  assert.equal(JSON.stringify({ cfg, usage, example }), before);
  for (const field of ['status', 'code', 'provider', 'model', 'reason', 'next', 'usage']) assert.ok(Object.hasOwn(override, field));
});

const root = path.join(__dirname, '..');
const cli = (args, input) => {
  const child = spawnSync(process.execPath, ['scripts/route.cjs', ...args], { cwd: root, encoding: 'utf8', input });
  assert.ifError(child.error); // Never skip or weaken subprocess checks when the sandbox denies them.
  assert.doesNotMatch(child.stderr, /\n\s+at /);
  return child;
};

test('CLI：READY=0、HOLD=2、JSON 一行及 README 示例真实输出', () => {
  const ready = cli(['examples/card.json', '--codex', 'green']);
  assert.equal(ready.status, 0);
  assert.equal(ready.stdout, `READY codex ${M.codexMain} | 低/中风险使用首选主力。\n`);
  assert.equal(ready.stderr, '');
  const hold = cli(['examples/card.json']);
  assert.equal(hold.status, 2);
  assert.match(hold.stdout, /^HOLD NO_WORKER_AVAILABLE: .* Next: .*--claude.*--codex.*\n$/);
  const invalid = cli(['config.json', '--json']);
  assert.equal(invalid.status, 2);
  assert.equal(JSON.parse(invalid.stdout).code, 'CARD_INVALID');
  const json = cli(['examples/card.json', '--claude', 'green', '--codex', 'red', '--json']);
  assert.equal(json.status, 0);
  const answer = JSON.parse(json.stdout);
  assert.equal(answer.provider, 'claude');
  assert.equal(json.stdout.trim().split('\n').length, 1);
});

test('CLI：用法、缺文件与非法 JSON=1，无堆栈', () => {
  for (const args of [[], ['examples/card.json', '--bad'], ['examples/card.json', '--codex'],
    ['examples/card.json', '--claude', 'unknown'], ['examples/card.json', '--usage'],
    ['examples/card.json', 'config.json'], ['examples/card.json', '--json', '--json'],
    ['missing-card.json'], ['examples/card.json', '--usage', 'missing-usage.json'], ['README.md']]) {
    const answer = cli(args);
    assert.equal(answer.status, 1, args.join(' '));
    assert.match(answer.stderr, /错误：.*\n用法：/);
    assert.equal(answer.stdout, '');
  }
});

test('CLI：读取真实额度 JSON 文件及命令行覆盖', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'route-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const usageFile = path.join(temp, 'usage.json');
  for (const [usage, options, provider] of [
    [{ claude: { h5: 35, d7: 20, previous: 'green' }, codex: { h5: 85, d7: 20 } }, [], 'claude'],
    [{ claude: { h5: 35, d7: 20 }, codex: { h5: 60, d7: 20, previous: 'yellow' } }, ['--codex', 'green'], 'codex'],
    [{ claude: { h5: 'bad', d7: 20 }, codex: { h5: 1 } }, [], null]
  ]) {
    fs.writeFileSync(usageFile, JSON.stringify(usage));
    const child = cli(['examples/card.json', '--usage', usageFile, '--json', ...options]);
    assert.equal(child.status, provider ? 0 : 2, child.stderr);
    assert.equal(JSON.parse(child.stdout).provider, provider);
  }
});

test('CLI：缺字段配置 HOLD，配置读取或 JSON 语法错误为 1，无堆栈', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'route-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  for (const [index, [source, mode, expected]] of [
    ['{}', 'config', 2], ['broken', 'config', 1], ['', 'missing-config', 1], ['broken', 'usage', 1]
  ].entries()) {
    const fixture = path.join(temp, String(index));
    fs.mkdirSync(path.join(fixture, 'scripts'), { recursive: true });
    const script = path.join(fixture, 'scripts', 'route.cjs');
    fs.copyFileSync(path.join(__dirname, 'route.cjs'), script);
    if (mode !== 'missing-config') {
      fs.writeFileSync(path.join(fixture, 'config.json'), mode === 'config' ? source : JSON.stringify(config));
    }
    const options = [];
    if (mode === 'usage') {
      const usageFile = path.join(fixture, 'usage.json');
      fs.writeFileSync(usageFile, source);
      options.push('--usage', usageFile);
    }
    const child = spawnSync(process.execPath, [script, path.resolve(root, 'examples/card.json'), '--json', ...options],
      { cwd: root, encoding: 'utf8' });
    assert.ifError(child.error);
    assert.equal(child.status, expected, child.stderr);
    assert.doesNotMatch(child.stderr, /\n\s+at /);
    if (expected === 2) assert.equal(JSON.parse(child.stdout).code, 'CONFIG_INVALID');
    else {
      assert.match(child.stderr, /错误：/);
      assert.equal(child.stdout, '');
    }
  }
});
