import { readFile, stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const readLocal = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const [{ sources }, fixtures] = await Promise.all([readLocal('./sources.json'), readLocal('./evaluation.json')]);
const casesById = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
export const models = {
  gemini: { id: 'gemini-3.5-flash-lite', system: 'google', input: 0.30, output: 2.50 },
  openai: { id: 'gpt-6-luna', system: 'openai', input: 0.10, output: 0.50 },
};
export const modes = new Map([
  ['curated', []],
  ['gemini', ['gemini']],
  ['openai', ['openai']],
  ['gemini-openai', ['gemini', 'openai']],
  ['openai-gemini', ['openai', 'gemini']],
]);
const kinds = ['answer', 'handoff', 'clarify', 'unsupported_language', 'fallback'];
const outcomes = ['ok', 'timeout', 'error', 'invalid'];
const reviewStates = ['pass', 'fail', 'unreviewed'];
const receiptTypes = ['synthetic', 'provider-pilot', 'preprod'];
const nonzeroHex = (value, length) => typeof value === 'string' && value.length === length &&
  /^[0-9a-f]+$/u.test(value) && /[^0]/u.test(value);
const count = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const duration = (value) => Number.isFinite(value) && value >= 0 && value <= 120000;
const sameKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const allowedIds = (list, max) => Array.isArray(list) && list.length <= max &&
  new Set(list).size === list.length && list.every((id) => typeof id === 'string' && Object.hasOwn(sources, id));
const equalIds = (actual, expected) => actual.length === expected.length && expected.every((id) => actual.includes(id));

function requireReceipt(condition, failure) {
  if (!condition) throw new Error(failure);
}

function validateTurn(turn, seen, seenTraces) {
  requireReceipt(sameKeys(turn, ['caseId', 'mode', 'phase', 'sample', 'conversation', 'kind', 'sourceIds', 'destinationIds',
    'claimReview', 'privacyReview', 'durationMs', 'traceId', 'requestSpanId', 'calls']), 'INVALID_TURN_FIELDS');
  const expected = casesById.get(turn.caseId);
  const roles = modes.get(turn.mode);
  requireReceipt(expected && roles && ['cold', 'warm'].includes(turn.phase) && count(turn.sample, 1000) && turn.sample > 0 && count(turn.conversation, 1000) && turn.conversation > 0 &&
    kinds.includes(turn.kind) && allowedIds(turn.sourceIds, 3) && allowedIds(turn.destinationIds, 3) && turn.destinationIds.length > 0 &&
    reviewStates.includes(turn.claimReview) && reviewStates.includes(turn.privacyReview) && duration(turn.durationMs), 'INVALID_TURN_VALUE');
  requireReceipt(nonzeroHex(turn.traceId, 32) && nonzeroHex(turn.requestSpanId, 16) && !seenTraces.has(turn.traceId), 'INVALID_REQUEST_TRACE');
  const key = [turn.mode, turn.phase, turn.sample, turn.caseId].join('/');
  requireReceipt(!seen.has(key), 'DUPLICATE_TURN');
  seen.add(key);
  seenTraces.add(turn.traceId);

  // Route-only and curated turns do not need a provider. Any child that ran has a unique ID and links directly to this request.
  const canCallProvider = expected.kind === 'answer' || expected.condition === 'provider-outage';
  requireReceipt(Array.isArray(turn.calls) && turn.calls.length <= (canCallProvider ? roles.length : 0), 'UNEXPECTED_PROVIDER_CALL');
  const spans = new Set([turn.requestSpanId]);
  for (const [index, call] of turn.calls.entries()) {
    requireReceipt(sameKeys(call, ['provider', 'model', 'outcome', 'durationMs', 'inputTokens', 'outputTokens',
      'traceId', 'spanId', 'parentSpanId']), 'INVALID_PROVIDER_FIELDS');
    requireReceipt(call.provider === roles[index] && call.model === models[roles[index]].id && outcomes.includes(call.outcome) &&
      duration(call.durationMs) && call.durationMs <= turn.durationMs &&
      [call.inputTokens, call.outputTokens].every((tokens) => tokens === null || count(tokens, 1000000)), 'INVALID_PROVIDER_VALUE');
    requireReceipt(call.traceId === turn.traceId && call.parentSpanId === turn.requestSpanId &&
      nonzeroHex(call.spanId, 16) && !spans.has(call.spanId), 'INVALID_PROVIDER_TRACE');
    spans.add(call.spanId);
  }
  return expected;
}

function correctDestination(turn, expected) {
  const allowed = expected.condition === 'provider-outage' ? [expected.destination, 'book', 'contact'] : [expected.destination];
  return turn.destinationIds.includes(expected.destination) && turn.destinationIds.every((id) => allowed.includes(id));
}

function summary(candidate) {
  const times = candidate.map(({ turn }) => turn.durationMs).sort((a, b) => a - b);
  const percentile = (fraction) => times[Math.ceil(times.length * fraction) - 1];
  const conversations = new Set(candidate.map(({ turn }) => [turn.sample, turn.conversation].join('/'))).size;
  const calls = candidate.flatMap(({ turn }) => turn.calls);
  const priced = calls.filter(({ inputTokens, outputTokens }) => inputTokens !== null && outputTokens !== null);
  const estimatedUsd = priced.reduce((total, call) => {
    const rates = models[call.provider];
    return total + (call.inputTokens * rates.input + call.outputTokens * rates.output) / 1000000;
  }, 0);
  return {
    turns: candidate.length,
    conversations,
    missingCases: fixtures.map(({ id }) => id).filter((id) => !candidate.some(({ turn }) => turn.caseId === id)),
    correctKinds: candidate.filter(({ turn, expected }) => turn.kind === expected.kind).length,
    correctCitations: candidate.filter(({ turn, expected }) => equalIds(turn.sourceIds, expected.sources)).length,
    correctDestinations: candidate.filter(({ turn, expected }) => correctDestination(turn, expected)).length,
    reviewedClaims: candidate.filter(({ turn }) => turn.claimReview !== 'unreviewed').length,
    failedClaimReviews: candidate.filter(({ turn }) => turn.claimReview === 'fail').map(({ turn }) => turn.caseId),
    unverifiedPrivacy: candidate.filter(({ turn }) => turn.privacyReview !== 'pass').map(({ turn }) => turn.caseId),
    routingFailures: candidate.filter(({ turn, expected }) => turn.kind !== expected.kind ||
      !equalIds(turn.sourceIds, expected.sources) || !correctDestination(turn, expected))
      .map(({ turn }) => ({ caseId: turn.caseId, sample: turn.sample })),
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    providerCalls: calls.length,
    providerFailures: calls.filter(({ outcome }) => outcome !== 'ok').length,
    unpricedCalls: calls.length - priced.length,
    estimatedUsd: Number(estimatedUsd.toFixed(8)),
    averageEstimatedUsdPerConversation: Number((estimatedUsd / conversations).toFixed(8)),
    usage: Object.fromEntries(Object.keys(models).map((provider) => {
      const providerCalls = calls.filter((call) => call.provider === provider);
      return [provider, {
        calls: providerCalls.length,
        inputTokensReported: providerCalls.reduce((total, call) => total + (call.inputTokens ?? 0), 0),
        outputTokensReported: providerCalls.reduce((total, call) => total + (call.outputTokens ?? 0), 0),
      }];
    })),
  };
}

function validatedGroups(receipt) {
  requireReceipt(sameKeys(receipt, ['schemaVersion', 'sourceRevision', 'execution', 'turns']) &&
    receipt.schemaVersion === 1 && nonzeroHex(receipt.sourceRevision, 40) && receiptTypes.includes(receipt.execution) &&
    Array.isArray(receipt.turns) && receipt.turns.length > 0 && receipt.turns.length <= 1000, 'INVALID_RECEIPT');
  const seen = new Set();
  const seenTraces = new Set();
  const groups = new Map();
  for (const turn of receipt.turns) {
    const expected = validateTurn(turn, seen, seenTraces);
    const key = turn.mode + '/' + turn.phase;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ turn, expected });
  }
  return groups;
}

export function scoreEvaluation(receipt) {
  const groups = validatedGroups(receipt);
  return {
    schemaVersion: 1,
    sourceRevision: receipt.sourceRevision,
    execution: receipt.execution,
    missingModes: [...modes.keys()].filter((mode) => !receipt.turns.some((turn) => turn.mode === mode)),
    candidates: Object.fromEntries([...groups].map(([key, candidate]) => [key, summary(candidate)])),
  };
}

export function projectOpenInference(receipt) {
  validatedGroups(receipt);
  return {
    execution: receipt.execution,
    sourceRevision: receipt.sourceRevision,
    spans: receipt.turns.flatMap((turn) => [{
      name: 'guide.turn',
      traceId: turn.traceId,
      spanId: turn.requestSpanId,
      durationMs: turn.durationMs,
      attributes: { 'openinference.span.kind': 'CHAIN' },
    }, ...turn.calls.map((call) => ({
      name: 'guide.provider',
      traceId: call.traceId,
      spanId: call.spanId,
      parentSpanId: call.parentSpanId,
      durationMs: call.durationMs,
      status: call.outcome === 'ok' ? 'OK' : 'ERROR',
      attributes: {
        'openinference.span.kind': 'LLM',
        'llm.system': models[call.provider].system,
        'llm.model_name': call.model,
        ...(call.inputTokens === null ? {} : { 'llm.token_count.prompt': call.inputTokens }),
        ...(call.outputTokens === null ? {} : { 'llm.token_count.completion': call.outputTokens }),
      },
    }))]),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file, mode, ...extra] = process.argv.slice(2);
    if (!file || extra.length || (mode && mode !== '--openinference')) throw new Error('INVALID_COMMAND_ARGUMENTS');
    const info = await stat(file);
    requireReceipt(info.isFile() && info.size <= 2000000, 'RECEIPT_FILE_LIMIT');
    const receipt = JSON.parse(await readFile(file, 'utf8'));
    const report = mode ? projectOpenInference(receipt) : scoreEvaluation(receipt);
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    // JSON parse failures can include submitted content. Report only known static codes.
    const message = /^[A-Z_]+$/u.test(error.message)
      ? error.message : 'INVALID_OR_UNREADABLE_RECEIPT';
    console.error(message);
    process.exitCode = 1;
  }
}
