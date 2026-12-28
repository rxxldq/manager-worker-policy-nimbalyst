'use strict';

// Node 18+, zero dependencies.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function defaultConfig() {
  try { return loadConfig(); } catch { return undefined; }
}

const providers = ['claude', 'codex'];
const uses = ['both', ...providers];
const tiers = ['main', 'top', 'light'];
const levels = ['green', 'yellow', 'red'];
const preferences = ['auto', 'codex', 'claude'];
const labels = { claude: 'Claude', codex: 'Codex' };
const day = 86400000;
const historyName = 'usage-history.jsonl';
const historyLimit = 2000;
const skillRoot = path.join(__dirname, '..');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const percentage = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

// Providers the config uses: both by default, or the one named in `use`.
const useOf = config => (config?.use === undefined ? 'both' : config.use);
const activeOf = config => (useOf(config) === 'both' || !uses.includes(useOf(config)) ? providers : [useOf(config)]);

function loadConfig(dir = skillRoot) {
  const base = readJson(path.join(dir, 'config.json'), 'config.json');
  if (!object(base)) throw new Error('config.json 必须是 JSON 对象。');
  const local = readJson(path.join(dir, 'config.local.json'), 'config.local.json', true);
  if (local === undefined) return base;
  if (!object(local)) throw new Error('config.local.json 必须是 JSON 对象。');

  const merged = { ...base, ...local };
  for (const key of ['providers', 'thresholds']) {
    if (!object(local[key]) || !object(base[key])) continue;
    merged[key] = { ...base[key], ...local[key] };
    for (const [group, values] of Object.entries(local[key])) {
      if (object(values) && Object.hasOwn(base[key], group) && object(base[key][group])) {
        merged[key][group] = { ...base[key][group], ...values };
      }
    }
  }
  return merged;
}

function readModelList() {
  const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  const cache = readJson(path.join(home, 'models_cache.json'), 'models_cache.json');
  return Array.isArray(cache?.models) ? cache.models : null;
}

function visibleModels(readModels) {
  let list;
  try {
    const data = readModels();
    list = Array.isArray(data) ? data : data?.models;
  } catch (error) {
    return { error: error instanceof SyntaxError ? 'models_cache.json 不是有效 JSON' : '无法读取 models_cache.json' };
  }
  const valid = Array.isArray(list) ? list.filter(item => nonempty(item?.slug) && nonempty(item.visibility)) : [];
  if (!valid.length) return { error: 'models_cache.json 结构无效' };
  return { slugs: valid.filter(item => item.visibility === 'list').map(item => item.slug) };
}

function parseSlug(slug) {
  const match = /^gpt-([0-9]+(?:\.[0-9]+)*)-([a-z0-9]+)$/.exec(slug);
  return match && { version: match[1].split('.').map(BigInt), family: match[2] };
}

function newer(left, right) {
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const a = left[i] ?? 0n;
    const b = right[i] ?? 0n;
    if (a !== b) return a > b;
  }
  return false;
}

function resolveModels(config, readModels, inspect = false) {
  const slots = [];
  for (const provider of activeOf(config)) {
    for (const tier of tiers) {
      const raw = config.providers[provider][tier];
      if (raw === undefined) continue;
      const family = raw.startsWith('latest:') ? raw.slice(7) : null;
      slots.push({ provider, tier, raw, family, model: family ? null : raw });
    }
  }
  const automatic = slots.filter(slot => slot.family);
  const list = inspect || automatic.length ? visibleModels(readModels) : {};
  const latest = new Map();
  for (const slug of list.slugs || []) {
    const parsed = parseSlug(slug);
    if (!parsed) continue;
    const best = latest.get(parsed.family);
    if (!best || newer(parsed.version, best.version)) {
      latest.set(parsed.family, { slug, version: parsed.version });
    }
  }
  for (const slot of automatic) {
    slot.model = latest.get(slot.family)?.slug ?? null;
    if (!slot.model) slot.error = list.error || '列表中没有该系列的可见模型';
  }
  const names = slots.map(slot => slot.model).filter(Boolean);
  return { slots, list, duplicate: new Set(names).size !== names.length };
}

const duplicateReason = '解析后的模型名称必须互不重复。';
const updateList = '运行一次 `codex debug models` 让 Codex 更新列表后重跑；仍没有就更新 Codex，或把这一档写成确切名字。';
const problemFor = slot => `${slot.provider}.${slot.tier}（${slot.raw}）${slot.error}。`;

function showModels(config) {
  const errors = configProblems(config);
  if (errors.length) {
    console.error('CONFIG_INVALID: ' + errors.join(' '));
    return 2;
  }
  const { slots, list, duplicate } = resolveModels(config, readModelList, true);
  for (const slot of slots) {
    console.log(`${slot.provider}.${slot.tier}: ${slot.raw} → ${slot.model || slot.error}`);
  }
  console.log('Codex 可见模型: ' + (list.error || list.slugs.join(', ') || '无'));
  if (duplicate) console.error('CONFIG_INVALID: ' + duplicateReason);
  return duplicate || slots.some(slot => !slot.model) ? 2 : 0;
}

function configProblems(config) {
  if (!object(config)) return ['config 必须是 JSON 对象。'];
  const errors = [];
  const names = [];
  if (!uses.includes(useOf(config))) errors.push('use 请填 both、claude 或 codex，或省略。');
  if (config.start !== undefined && !['ask', 'auto', 'manual'].includes(config.start)) errors.push('start 请填 ask、auto 或 manual，或省略（按 ask）。');
  const active = activeOf(config);
  const goodName = name => nonempty(name) && name === name.trim() && !/\s/.test(name);
  for (const provider of active) {
    for (const tier of tiers) {
      const name = config.providers?.[provider]?.[tier];
      if (tier === 'light' && name === undefined) continue;
      const key = `providers.${provider}.${tier}`;
      if (typeof name === 'string' && name.startsWith('latest:')) {
        if (provider !== 'codex') errors.push(`${key} 请用 opus 等 Claude 别名，版本跟随宿主。`);
        else if (!/^latest:[a-z0-9]+$/.test(name)) errors.push(`${key} 的系列名只能用小写字母和数字。`);
      }
      if (!goodName(name)) errors.push(`${key} 请填无空白的模型名称。`);
      else names.push(name);
    }
  }
  if (new Set(names).size !== names.length) errors.push('模型名称必须互不重复，以便确定供应商和档位。');
  if (useOf(config) === 'both') {
    if (!preferences.includes(config.workerPreference)) errors.push('workerPreference 请填 auto、codex 或 claude。');
    if (!providers.includes(config.highRiskWorker)) errors.push('highRiskWorker 请填 claude 或 codex。');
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
  if (card.providerPreference !== undefined && !preferences.includes(card.providerPreference)) {
    errors.push('providerPreference 请填 auto、codex 或 claude，或省略。');
  }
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

function levelFor(sample, thresholds = defaultConfig()?.thresholds) {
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

// One provider's forecast input: weekly percentage, plus reset time and plan when they are well formed.
function sampleOf(raw) {
  if (!object(raw) || !percentage(raw.d7)) return null;
  const sample = { d7: raw.d7 };
  const at = raw.d7ResetsAt;
  const time = typeof at === 'number' ? at * 1000
    : typeof at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/.test(at) ? Date.parse(at) : NaN;
  if (Number.isFinite(new Date(time).getTime())) sample.d7ResetsAt = new Date(time).toISOString();
  if (typeof raw.plan === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(raw.plan)) sample.plan = raw.plan;
  return sample;
}

// A tier given by hand has no forecast data.
function snapshotOf(usage, overrides) {
  const snapshot = {};
  for (const provider of providers) {
    const sample = overrides[provider] === undefined && sampleOf(usage?.[provider]);
    if (sample) snapshot[provider] = sample;
  }
  return snapshot;
}

// Expected weekly percentage at the next reset, or null when there is not enough data.
function projection(provider, sample, history, readAt, now) {
  if (!sample?.d7ResetsAt) return null;
  const reset = Date.parse(sample.d7ResetsAt);
  const remaining = reset - readAt;
  if (reset - now < -300000 || remaining > 7 * day + 300000) return null;
  const rows = history
    .map(record => ({ time: Date.parse(record?.time), point: sampleOf(record?.[provider]) }))
    .filter(row => row.point && row.time >= readAt - 7 * day && row.time <= readAt)
    .sort((a, b) => a.time - b.time);
  let plan, first, previous, peak;
  let increase = 0;
  for (const { time, point } of [...rows, { time: readAt, point: sample }]) {
    if (point.plan && plan && point.plan !== plan) {
      first = previous = undefined;
      increase = 0;
    }
    plan = point.plan || plan;
    first ??= time;
    if (previous) {
      // Reset times more than a day apart mean a new window. Within one window only usage above its
      // highest reading counts. Without both times, a drop above 1 point is taken as a reset.
      const gap = Math.abs(Date.parse(point.d7ResetsAt) - Date.parse(previous.d7ResetsAt));
      const fresh = Number.isFinite(gap) ? gap > day : point.d7 - previous.d7 < -1;
      increase += fresh ? point.d7 : Math.max(0, point.d7 - (Number.isFinite(gap) ? peak : previous.d7));
      peak = fresh ? point.d7 : Math.max(peak, point.d7);
    } else peak = point.d7;
    previous = point;
  }
  const left = Math.max(0, remaining) / day;
  const span = (readAt - first) / day;
  if (span < 2 && 7 - left < 1) return null;
  return sample.d7 + (span >= 2 ? increase / span : sample.d7 / (7 - left)) * left;
}

// Picks a main worker for low and medium risk. `project` is only called when both share a tier.
function preferWorker(mode, tier, project) {
  const available = providers.filter(provider => ['green', 'yellow'].includes(tier[provider]));
  const state = `Codex 为 ${tier.codex}，Claude 为 ${tier.claude}`;
  if (!available.length) return { basis: `${state}，没有可用主力` };
  const use = (provider, why) => ({ provider, basis: `${why}用 ${labels[provider]}` });
  if (mode !== 'auto') {
    return available.includes(mode) ? use(mode, `${labels[mode]} 为 ${tier[mode]}，`)
      : use(available[0], `${labels[mode]} 为 ${tier[mode]}，改`);
  }
  if (available.length === 1) return use(available[0], `${state}，`);
  if (tier.codex !== tier.claude) return use(available.find(provider => tier[provider] === 'green'), `${state}，green 优先，`);
  const codex = project('codex');
  const claude = project('claude');
  if (codex === null || claude === null) return use('codex', `两家均为 ${tier.codex}，预测数据不足，`);
  const percent = value => `${Number(value.toFixed(1))}%`;
  const forecast = `预计到重置时 Codex ${percent(codex)}、Claude ${percent(claude)}，`;
  if (Math.abs(codex - claude) < 10) return use('codex', `${forecast}相差不到 10 点，`);
  return use(codex < claude ? 'codex' : 'claude', `${forecast}取较低的一家，`);
}

function decide(card, config = defaultConfig(), usage = {}, overrides = {}, readModels = readModelList,
  { history = [], now = Date.now(), readAt = now } = {}) {
  const knownUsage = {};
  const result = (status, code, provider, model, reason, next = '', extra = {}) => {
    const ignored = card?.risk === 'high' && card.providerPreference !== undefined &&
      !['CARD_INVALID', 'CONFIG_INVALID'].includes(code);
    return { status, code, provider, model, reason: ignored ? `${reason}高风险任务已忽略 providerPreference。` : reason,
      next, usage: knownUsage, ...extra };
  };
  const hold = (code, reason, next) => result('HOLD', code, null, null, reason, next);
  const cardErrors = cardProblems(card);
  if (cardErrors.length) return hold('CARD_INVALID', cardErrors.join(' '), '逐项修改任务卡后重跑。');
  const configErrors = configProblems(config);
  if (configErrors.length) return hold('CONFIG_INVALID', configErrors.join(' '), '检查 config.local.json 和 config.json 后重跑。');
  const use = useOf(config);
  const single = use !== 'both';
  if (single && card.manager !== undefined && card.manager !== use) {
    return hold('CARD_INVALID', `当前只启用 ${use}（use=${use}），manager 写了 ${card.manager}。`,
      `把 manager 改成 ${use} 或省略；要两家都用，改 config.local.json 的 use。`);
  }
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
  const { slots, list, duplicate } = resolveModels(config, readModels);
  if (duplicate) return hold('CONFIG_INVALID', duplicateReason, '修改 config.local.json 中重复的名字。');
  const missing = slot => hold('MODEL_LIST_UNAVAILABLE', problemFor(slot), updateList);
  const select = (provider, tier, reason) => {
    const slot = slots.find(entry => entry.provider === provider && entry.tier === tier);
    return slot.model ? ready(provider, slot.model, reason) : missing(slot);
  };
  let requested;
  if (card.requestedModel !== undefined) {
    const name = card.requestedModel;
    requested = slots.find(slot => slot.model === name) || slots.find(slot => slot.raw === name);
    if (!requested) {
      const parsed = parseSlug(name);
      const familySlot = parsed && slots.find(slot => slot.family === parsed.family);
      if (familySlot && list.slugs?.includes(name)) {
        if (familySlot.tier === 'top') {
          return hold('MODEL_UNSUPPORTED', `自动顶档只用最新一代，当前是 ${familySlot.model}。`,
            `改用 ${familySlot.model} 或 ${familySlot.raw}。确实要旧版，就在 config.local.json 把 providers.${familySlot.provider}.top 固定为 ${name}。`);
        }
        requested = { ...familySlot, model: name };
      } else if (list.error) return missing(familySlot || slots.find(slot => slot.family));
    }
    if (requested && !requested.model) return missing(requested);
    if (!requested && single && tiers.some(tier => config.providers?.[use === 'claude' ? 'codex' : 'claude']?.[tier] === name)) {
      return hold('MODEL_UNSUPPORTED', `指定模型属于另一家；当前只启用 ${use}（use=${use}）。`,
        '改任务卡里的 requestedModel，或把 config.local.json 的 use 改成 both。');
    }
    if (!requested) {
      return hold('MODEL_UNSUPPORTED', `指定模型不在当前配置的 ${slots.length} 个模型中。`, '核对宿主支持的模型并修改配置或任务卡，不自动替换。');
    }
    if (unavailable(requested.provider)) {
      return hold('REQUESTED_MODEL_UNAVAILABLE', '指定模型的供应商为 red 或 unknown；保留指定模型。', nextFor(requested.provider));
    }
    if (requested.tier !== 'top' && card.tier === 'top') {
      return hold('CARD_INVALID', `requestedModel 为${requested.tier === 'main' ? '主力' : '轻档'}，但 tier=top。`, '修正请求模型或移除 tier，不自动替换。');
    }
  }
  // In single mode high risk already means top, so tier=top alone needs no entry evidence.
  const highTop = single && card.risk === 'high' && !requested;
  if (!highTop && (card.tier === 'top' || requested?.tier === 'top')) {
    const justified = card.topTrigger === 'capability-failure' ? nonempty(card.failureEvidence)
      : card.topTrigger === 'final-review' && card.checksPassed === true && /^[a-fA-F0-9]{64}$/.test(card.candidateSha256 || '');
    if (!justified) {
      return hold('TOP_TIER_NOT_JUSTIFIED', '顶档入口证据不足。', '能力失败须填 failureEvidence；整体最后检查须 checksPassed=true 和真实的 64 位 candidateSha256。');
    }
    const provider = requested?.provider || card.manager || (single ? use : 'claude');
    if (unavailable(provider)) return hold('TOP_TIER_UNAVAILABLE', '顶档供应商为 red 或 unknown；不替换。', nextFor(provider));
    if (knownUsage[provider] === 'yellow' && card.risk !== 'high') {
      return hold('TOP_TIER_UNAVAILABLE', 'yellow 下顶档只留给高风险任务；当前为低/中风险。',
        '等待额度回到 green 后在任务边界重跑，或改用主力。');
    }
    const reason = knownUsage[provider] === 'green'
      ? '顶档入口成立，供应商为 green；证据仍须经理核实。'
      : '顶档入口成立，供应商为 yellow 且任务为高风险；证据仍须经理核实。';
    return requested ? ready(provider, requested.model, reason) : select(provider, 'top', reason);
  }
  if (requested) return ready(requested.provider, requested.model, '遵守用户指定模型，不自动替换。');
  if (single) {
    const names = config.providers[use];
    if (card.risk === 'high') {
      if (unavailable(use)) return hold('HIGH_RISK_WAIT', `高风险使用 ${use} 的顶档，当前额度为 ${knownUsage[use]}；不降档。`, nextFor(use));
      return select(use, 'top', `单家模式（use=${use}）：高风险使用 ${use} 里最强的顶档，不降档，不需要 topTrigger。`);
    }
    if (unavailable(use)) return hold('NO_WORKER_AVAILABLE', `${use} 额度为 ${knownUsage[use]}，暂停新模型任务。`, nextFor(use));
    const light = card.risk === 'low' && ['mechanical', 'implementation'].includes(card.kind);
    if (light && names.light) return select(use, 'light', `单家模式（use=${use}）：低风险的机械或实施任务使用轻档。`);
    return select(use, 'main', `单家模式（use=${use}）：${light ? '没有配置轻档，使用主力。' : '该任务使用主力。'}`);
  }
  if (card.risk === 'high') {
    const provider = config.highRiskWorker;
    if (unavailable(provider)) return hold('HIGH_RISK_WAIT', '高风险主力不可用；不跨供应商、不降档。', nextFor(provider));
    return select(provider, 'main', '高风险使用指定供应商主力，不因额度降档。');
  }
  const mode = card.providerPreference ?? config.workerPreference;
  const source = card.providerPreference === undefined ? 'config' : 'card';
  const snapshot = snapshotOf(usage, overrides);
  const { provider, basis } = preferWorker(mode, knownUsage, name => projection(name, snapshot[name], history, readAt, now));
  const usagePreference = { mode, source, basis };
  if (!provider) {
    const next = providers.filter(name => knownUsage[name] === 'unknown').map(nextFor);
    return result('HOLD', 'NO_WORKER_AVAILABLE', null, null, '两家均为 red 或 unknown，暂停新模型任务。',
      next.length ? next.join(' ') : '等待额度恢复，在下一任务边界重跑。', { usagePreference });
  }
  const answer = select(provider, 'main',
    `低/中风险使用主力。${source === 'card' ? '任务卡偏好' : '用量偏好'} ${mode}：${basis}。`);
  return { ...answer, usagePreference };
}

// History only refines the forecast, so a file that cannot be read or written never changes the outcome.
function readHistory(dir = skillRoot) {
  let source = '';
  try { source = fs.readFileSync(path.join(dir, historyName), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') return { records: [], source, lines: 0, blocked: true }; }
  const lines = source.split('\n').filter(line => line.trim());
  const records = lines.flatMap(line => {
    try {
      const record = JSON.parse(line);
      return Number.isFinite(Date.parse(record?.time)) ? [record] : [];
    } catch { return []; }
  });
  return { records, source, lines: lines.length, blocked: false };
}

// Appends one reading unless that reading time is already stored; expired or surplus lines are dropped
// by replacing the whole file.
function writeHistory(history, snapshot, readAt, now, dir = skillRoot) {
  if (history.blocked || !Object.keys(snapshot).length ||
      history.records.some(record => Date.parse(record.time) === readAt)) return;
  const file = path.join(dir, historyName);
  const temporary = `${file}.${process.pid}.tmp`;
  const kept = history.records.filter(record => Date.parse(record.time) >= now - 14 * day).slice(1 - historyLimit);
  const line = JSON.stringify({ time: new Date(readAt).toISOString(), ...snapshot }) + '\n';
  try {
    if (kept.length === history.lines) {
      fs.appendFileSync(file, (history.source && !history.source.endsWith('\n') ? '\n' : '') + line);
      return;
    }
    fs.writeFileSync(temporary, kept.map(record => JSON.stringify(record) + '\n').join('') + line);
    fs.renameSync(temporary, file);
  } catch {
    try { fs.unlinkSync(temporary); } catch { /* nothing left behind */ }
  }
}

// What a usage file's numbers are judged against, shared by the command line and the hook. The file's
// modification time is when they were read; its own record is left out so both see the same history.
function forecastInput(usageFile, dir = skillRoot) {
  const stored = readHistory(dir);
  const now = Date.now();
  const readAt = usageFile ? Math.min(fs.statSync(usageFile).mtime.getTime(), now) : now;
  const history = stored.records.filter(record => Date.parse(record.time) !== readAt).slice(1 - historyLimit);
  return { stored, history, readAt, now };
}

function readJson(file, label, optional = false) {
  let source;
  try { source = fs.readFileSync(file, 'utf8'); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return undefined;
    throw Object.assign(new Error(`${label}读不了；请检查路径和读取权限。`), { code: error.code });
  }
  try { return JSON.parse(source.replace(/^\uFEFF/, '')); }
  catch { throw new SyntaxError(`${label}不是有效 JSON；请检查语法。`); }
}

function main(args) {
  try {
    if (args.length === 1 && args[0] === '--models') return showModels(loadConfig());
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
    const config = loadConfig();
    const usage = usageFile ? readJson(usageFile, '额度文件') : {};
    const input = forecastInput(usageFile);
    const answer = decide(card, config, usage, overrides, readModelList, input);
    if (usageFile) writeHistory(input.stored, snapshotOf(usage, overrides), input.readAt, input.now);
    process.stdout.write((json ? JSON.stringify(answer) : answer.status === 'READY'
      ? `READY ${answer.provider} ${answer.model || '-'} | ${answer.reason}`
      : `HOLD ${answer.code}: ${answer.reason} Next: ${answer.next}`) + '\n');
    return answer.status === 'READY' ? 0 : 2;
  } catch (error) {
    process.stderr.write(`错误：${error.message}\n用法：node scripts/route.cjs <card.json> [--usage usage.json] [--claude green|yellow|red] [--codex green|yellow|red] [--json]\n      node scripts/route.cjs --models\n`);
    return 1;
  }
}

module.exports = { decide, levelFor, loadConfig, forecastInput };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
