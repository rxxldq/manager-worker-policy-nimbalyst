'use strict';

// Node 18+, zero dependencies. Reading configuration and explicit inputs only.
const fs = require('node:fs');
const path = require('node:path');
// Defer malformed/missing file diagnostics to the CLI's guarded reader.
let defaultConfig;
try { defaultConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')); }
catch { defaultConfig = undefined; }
const providers = ['claude', 'codex'];
const levels = ['green', 'yellow', 'red'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const percentage = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

function configProblems(config) {
  if (!object(config)) return ['config 必须是 JSON 对象。'];
  const errors = [];
  const names = [];
  for (const provider of providers) {
    for (const tier of ['main', 'top']) {
      const name = config.providers?.[provider]?.[tier];
      if (!nonempty(name) || name !== name.trim() || /\s/.test(name)) {
        errors.push(`providers.${provider}.${tier} 请填无空白的模型名称。`);
      } else names.push(name);
    }
  }
  if (new Set(names).size !== names.length) errors.push('四个模型名称必须互不重复，以便确定供应商和档位。');
  for (const field of ['workerPreference', 'highRiskWorker']) {
    if (!providers.includes(config[field])) errors.push(`${field} 请填 claude 或 codex。`);
  }
  for (const group of ['yellow', 'red', 'yellowRecovery', 'redRecovery']) {
    for (const window of ['h5', 'd7']) {
      if (!percentage(config.thresholds?.[group]?.[window])) {
        errors.push(`thresholds.${group}.${window} 请填 0–100 的数值。`);
      }
    }
  }
  if (!errors.length) {
    for (const window of ['h5', 'd7']) {
      const t = config.thresholds;
      if (!(t.yellowRecovery[window] < t.yellow[window] &&
            t.yellow[window] <= t.redRecovery[window] &&
            t.redRecovery[window] < t.red[window])) {
        errors.push(`thresholds 的 ${window} 必须满足 yellowRecovery < yellow <= redRecovery < red。`);
      }
    }
  }
  return errors;
}

function cardProblems(card) {
  if (!object(card)) return ['任务卡必须是 JSON 对象；请按 references/task-card.md 重写。'];
  const errors = [];
  for (const field of ['id', 'goal']) {
    if (!nonempty(card[field])) errors.push(`${field} 不能为空；请填非空字符串。`);
  }
  if (!['low', 'medium', 'high'].includes(card.risk)) errors.push('risk 请填 low、medium 或 high。');
  if (!['implementation', 'planning', 'review', 'mechanical'].includes(card.kind)) {
    errors.push('kind 请填 implementation、planning、review 或 mechanical。');
  }
  for (const field of ['inputs', 'outputs', 'acceptance', 'stopConditions']) {
    if (!Array.isArray(card[field])) errors.push(`${field} 必须存在且为字符串数组。`);
    else {
      if (card[field].some(value => !nonempty(value))) errors.push(`${field} 的每一项请填非空字符串。`);
      const needsItem = ['acceptance', 'stopConditions'].includes(field) ||
        (field === 'outputs' && ['implementation', 'mechanical'].includes(card.kind));
      if (needsItem && !card[field].length) errors.push(`${field} 至少填一项。`);
    }
  }
  if (card.manager !== undefined && !providers.includes(card.manager)) errors.push('manager 请填 claude 或 codex，或省略。');
  for (const field of ['existingScript', 'requestedModel', 'failureEvidence', 'candidateSha256']) {
    if (card[field] !== undefined && typeof card[field] !== 'string') errors.push(`${field} 请填字符串，或省略。`);
  }
  if (card.requestedModel !== undefined && !nonempty(card.requestedModel)) errors.push('requestedModel 请填非空模型名，或省略。');
  if (card.tier !== undefined && card.tier !== 'top') errors.push('tier 只支持 top；主力请省略 tier。');
  if (card.topTrigger !== undefined && !['capability-failure', 'final-review'].includes(card.topTrigger)) {
    errors.push('topTrigger 请填 capability-failure 或 final-review，或省略。');
  }
  if (card.checksPassed !== undefined && typeof card.checksPassed !== 'boolean') errors.push('checksPassed 请填布尔值 true/false，或省略。');
  return errors;
}

function levelFor(sample, thresholds = defaultConfig?.thresholds) {
  if (!thresholds || !['yellow', 'red', 'yellowRecovery', 'redRecovery'].every(group =>
    ['h5', 'd7'].every(window => percentage(thresholds[group]?.[window])))) return 'unknown';
  if (!object(sample) || !percentage(sample.h5) || !percentage(sample.d7) ||
      (sample.previous !== undefined && !levels.includes(sample.previous))) return 'unknown';
  const at = group => sample.h5 >= thresholds[group].h5 || sample.d7 >= thresholds[group].d7;
  const below = group => sample.h5 < thresholds[group].h5 && sample.d7 < thresholds[group].d7;
  if (at('red')) return 'red';
  if (sample.previous === 'red' && !below('redRecovery')) return 'red';
  // A previous red falls one band at a time; the caller carries the returned level.
  if (sample.previous === 'red') return 'yellow';
  if (at('yellow')) return 'yellow';
  if (sample.previous === 'yellow' && !below('yellowRecovery')) return 'yellow';
  return 'green';
}

function decide(card, config = defaultConfig, usage = {}, overrides = {}) {
  const knownUsage = {};
  const result = (status, code, provider, model, reason, next = '', extra = {}) =>
    ({ status, code, provider, model, reason, next, usage: knownUsage, ...extra });
  const hold = (code, reason, next) => result('HOLD', code, null, null, reason, next);
  const cardErrors = cardProblems(card);
  if (cardErrors.length) return hold('CARD_INVALID', cardErrors.join(' '), '逐项修改任务卡后重跑。');
  const configErrors = configProblems(config);
  if (configErrors.length) return hold('CONFIG_INVALID', configErrors.join(' '), '修正 config.json 后重跑。');
  for (const provider of providers) {
    knownUsage[provider] = overrides[provider] !== undefined
      ? (levels.includes(overrides[provider]) ? overrides[provider] : 'unknown')
      : levelFor(usage?.[provider], config.thresholds);
  }
  const ready = (provider, model, reason, extra) => result('READY', 'READY', provider, model, reason, '', extra);
  const unavailable = provider => ['red', 'unknown'].includes(knownUsage[provider]);
  const nextFor = provider => knownUsage[provider] === 'unknown'
    ? `请用户查看 ${provider} 额度后加 --${provider} green|yellow|red，或提供有效 --usage 文件。`
    : `等待 ${provider} 额度恢复，在下一任务边界重跑。`;
  if (nonempty(card.existingScript)) {
    return ready('script', null, '优先复用既有脚本；不检查额度，不执行脚本。', { executor: 'script' });
  }
  let requested;
  if (card.requestedModel !== undefined) {
    for (const provider of providers) {
      for (const tier of ['main', 'top']) {
        if (config.providers[provider][tier] === card.requestedModel) requested = { provider, tier };
      }
    }
    if (!requested) return hold('MODEL_UNSUPPORTED', '指定模型不在 config.json 的四个模型中。', '核对宿主支持的模型并修改配置或任务卡，不自动替换。');
    if (unavailable(requested.provider)) {
      return hold('REQUESTED_MODEL_UNAVAILABLE', '指定模型的供应商为 red 或 unknown；保留指定模型。', nextFor(requested.provider));
    }
    if (requested.tier === 'main' && card.tier === 'top') {
      return hold('CARD_INVALID', 'requestedModel 为主力，但 tier=top。', '修正请求模型或移除 tier，不自动替换。');
    }
  }
  if (card.tier === 'top' || requested?.tier === 'top') {
    const justified = card.topTrigger === 'capability-failure' ? nonempty(card.failureEvidence)
      : card.topTrigger === 'final-review' && card.checksPassed === true && /^[a-fA-F0-9]{64}$/.test(card.candidateSha256 || '');
    if (!justified) {
      return hold('TOP_TIER_NOT_JUSTIFIED', '顶档入口证据不足。', '能力失败须填 failureEvidence；整体最后检查须 checksPassed=true 和真实的 64 位 candidateSha256。');
    }
    const provider = requested?.provider || card.manager || 'claude';
    if (unavailable(provider)) return hold('TOP_TIER_UNAVAILABLE', '顶档供应商为 red 或 unknown；不替换。', nextFor(provider));
    if (knownUsage[provider] === 'yellow' && card.risk !== 'high') {
      return hold('TOP_TIER_UNAVAILABLE', 'yellow 下顶档只留给高风险任务；当前为低/中风险。',
        '等待额度回到 green 后在任务边界重跑，或改用主力。');
    }
    const reason = knownUsage[provider] === 'green'
      ? '顶档入口成立，供应商为 green；证据仍须经理核实。'
      : '顶档入口成立，供应商为 yellow 且任务为高风险；证据仍须经理核实。';
    return ready(provider, config.providers[provider].top, reason);
  }
  if (requested) return ready(requested.provider, card.requestedModel, '遵守用户指定模型，不自动替换。');
  if (card.risk === 'high') {
    const provider = config.highRiskWorker;
    if (unavailable(provider)) return hold('HIGH_RISK_WAIT', '高风险主力不可用；不跨供应商、不降档。', nextFor(provider));
    return ready(provider, config.providers[provider].main, '高风险使用指定供应商主力，不因额度降档。');
  }
  const preferred = config.workerPreference;
  const other = preferred === 'claude' ? 'codex' : 'claude';
  let selected = preferred;
  if (knownUsage[preferred] === 'yellow' && knownUsage[other] === 'green') selected = other;
  else if (unavailable(preferred)) {
    if (!unavailable(other)) selected = other;
    else {
      const next = providers.filter(provider => knownUsage[provider] === 'unknown').map(nextFor);
      return hold('NO_WORKER_AVAILABLE', '两家均为 red 或 unknown，暂停新模型任务。', next.length ? next.join(' ') : '等待额度恢复，在下一任务边界重跑。');
    }
  }
  return ready(selected, config.providers[selected].main,
    selected === preferred ? '低/中风险使用首选主力。' : '低/中风险按额度改派另一家主力。');
}

function readJson(file, label) {
  let source;
  try { source = fs.readFileSync(file, 'utf8'); }
  catch { throw new Error(`${label}读不了；请检查路径和读取权限。`); }
  try { return JSON.parse(source.replace(/^\uFEFF/, '')); }
  catch { throw new Error(`${label}不是有效 JSON；请检查语法。`); }
}

function main(args) {
  try {
    let cardFile;
    let usageFile;
    let json = false;
    const overrides = {};
    const seen = new Set();
    for (let index = 0; index < args.length; index++) {
      const arg = args[index];
      if (arg.startsWith('--')) {
        if (!['--usage', '--claude', '--codex', '--json'].includes(arg) || seen.has(arg)) throw new Error('未知或重复选项。');
        seen.add(arg);
        if (arg === '--json') { json = true; continue; }
        const value = args[++index];
        if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少参数。`);
        if (arg === '--usage') usageFile = value;
        else {
          if (!levels.includes(value)) throw new Error(`${arg} 必须为 green、yellow 或 red。`);
          overrides[arg.slice(2)] = value;
        }
      } else {
        if (cardFile) throw new Error('只能提供一个任务卡文件。');
        cardFile = arg;
      }
    }
    if (!cardFile) throw new Error('缺少任务卡文件。');
    const card = readJson(cardFile, '任务卡');
    const config = readJson(path.join(__dirname, '..', 'config.json'), '配置');
    const usage = usageFile ? readJson(usageFile, '额度文件') : {};
    const answer = decide(card, config, usage, overrides);
    process.stdout.write((json ? JSON.stringify(answer) : answer.status === 'READY'
      ? `READY ${answer.provider} ${answer.model || '-'} | ${answer.reason}`
      : `HOLD ${answer.code}: ${answer.reason} Next: ${answer.next}`) + '\n');
    return answer.status === 'READY' ? 0 : 2;
  } catch (error) {
    process.stderr.write(`错误：${error.message}\n用法：node scripts/route.cjs <card.json> [--usage usage.json] [--claude green|yellow|red] [--codex green|yellow|red] [--json]\n`);
    return 1;
  }
}

module.exports = { decide, levelFor };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
