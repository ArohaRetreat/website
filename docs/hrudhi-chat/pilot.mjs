import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { models, modes, scoreEvaluation } from './score.mjs';

const fixtures = JSON.parse(await readFile(new URL('./evaluation.json', import.meta.url), 'utf8'));
const publishedFacts = fixtures.filter(({ kind }) => kind === 'answer')
  .map(({ id, answer, sources }) => ({ topic: id, fact: answer, sourceIds: sources }));
const phases = ['cold', 'warm'];
const maxPaidCalls = 100;
const budgetUsd = 1;
const inputTokenReserve = 16000;
const outputLimits = [220, 100];
const payloadByteLimit = 4096;
const replySchema = {
  type: 'object',
  properties: {
    accept: { type: 'boolean' },
    sourceIds: { type: 'array', items: { type: 'string' } },
  },
  required: ['accept', 'sourceIds'],
  additionalProperties: false,
};
const keyNames = { gemini: 'HRUDHI_GEMINI_API_KEY', openai: 'HRUDHI_OPENAI_API_KEY' };
const timeoutMs = [2000, 1000];

export function pilotPlan() {
  let providerCalls = 0;
  let reservedUsd = 0;
  for (const roles of modes.values()) {
    for (const [index, provider] of roles.entries()) {
      const calls = publishedFacts.length * phases.length;
      providerCalls += calls;
      reservedUsd += calls * (inputTokenReserve * models[provider].input +
        outputLimits[index] * models[provider].output) / 1000000;
    }
  }
  if (providerCalls > maxPaidCalls || reservedUsd > budgetUsd) throw new Error('PILOT_BUDGET_EXCEEDED');
  return { fixtureTurns: fixtures.length * modes.size * phases.length, providerCalls,
    maxPaidCalls, reservedUsd: Number(reservedUsd.toFixed(8)), budgetUsd };
}

function requestFor(provider, message, secrets, index) {
  const model = models[provider].id;
  if (provider === 'openai') {
    return {
      url: 'https://api.openai.com/v1/responses',
      headers: { Authorization: 'Bearer ' + secrets.openai },
      payload: { model, input: message, store: false, reasoning: { effort: 'none' },
        max_output_tokens: outputLimits[index],
        text: { format: { type: 'json_schema', name: 'source_selection', strict: true, schema: replySchema } } },
    };
  }
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    headers: { 'x-goog-api-key': secrets.gemini },
    payload: { contents: [{ parts: [{ text: message }] }],
      generationConfig: { maxOutputTokens: outputLimits[index], thinkingConfig: { thinkingLevel: 'minimal' },
        responseMimeType: 'application/json', responseJsonSchema: replySchema } },
  };
}

function decode(provider, data) {
  if (provider === 'openai') {
    return {
      output: data.output?.find(({ type }) => type === 'message')?.content
        ?.find(({ type }) => type === 'output_text')?.text,
      inputTokens: data.usage?.input_tokens,
      outputTokens: data.usage?.output_tokens,
    };
  }
  const usage = data.usageMetadata;
  return {
    output: data.candidates?.[0]?.content?.parts?.find(({ thought, text }) => !thought && text)?.text,
    inputTokens: usage?.promptTokenCount,
    outputTokens: usage ? (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0) : null,
  };
}

async function selectSources(provider, fixture, draft, secrets, index, fetchImpl) {
  const started = performance.now();
  const message = JSON.stringify({
    task: draft ? 'Review the proposed source IDs for this topic. Return accept and the supported source IDs.'
      : 'Return accept and the source IDs that directly support the given topic. Use only the approved facts.',
    topic: fixture.id,
    facts: publishedFacts,
    ...(draft ? { proposedSourceIds: draft } : {}),
  });
  const { url, headers, payload } = requestFor(provider, message, secrets, index);
  const body = JSON.stringify(payload);
  if (Buffer.byteLength(body) > payloadByteLimit) throw new Error('PILOT_PAYLOAD_TOO_LARGE');
  let outcome = 'error';
  let inputTokens = null;
  let outputTokens = null;
  let selection = null;
  try {
    const response = await fetchImpl(url, {
      method: 'POST', redirect: 'error', headers: { ...headers, 'Content-Type': 'application/json' },
      body, signal: AbortSignal.timeout(timeoutMs[index]),
    });
    if (response.ok) {
      outcome = 'invalid';
      const decoded = decode(provider, await response.json());
      inputTokens = Number.isSafeInteger(decoded.inputTokens) && decoded.inputTokens >= 0 ? decoded.inputTokens : null;
      outputTokens = Number.isSafeInteger(decoded.outputTokens) && decoded.outputTokens >= 0 ? decoded.outputTokens : null;
      const value = JSON.parse(decoded.output);
      if (value?.accept === true && Object.keys(value).length === 2 &&
          Array.isArray(value.sourceIds) && value.sourceIds.length >= 1 &&
          value.sourceIds.length <= 3 && new Set(value.sourceIds).size === value.sourceIds.length &&
          value.sourceIds.every((id) => fixture.sources.includes(id) && (!draft || draft.includes(id)))) {
        selection = value.sourceIds;
        outcome = 'ok';
      }
    }
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') outcome = 'timeout';
  }
  if (inputTokens > inputTokenReserve || outputTokens > outputLimits[index]) throw new Error('PILOT_TOKEN_LIMIT_EXCEEDED');
  return { selection, outcome, inputTokens, outputTokens, durationMs: Math.ceil(performance.now() - started) };
}

export async function runPilot({ sourceRevision, secrets, fetchImpl = fetch }) {
  const plan = pilotPlan();
  if (!/^[a-f0-9]{40}$/u.test(sourceRevision)) throw new Error('INVALID_SOURCE_REVISION');
  if (Object.keys(keyNames).some((provider) => !secrets[provider]?.trim())) throw new Error('PILOT_CREDENTIALS_REQUIRED');
  const turns = [];
  let callsStarted = 0;
  for (const phase of phases) {
    for (const [mode, roles] of modes) {
      for (const [index, fixture] of fixtures.entries()) {
        const started = performance.now();
        const traceId = randomBytes(16).toString('hex');
        const requestSpanId = randomBytes(8).toString('hex');
        const calls = [];
        let selection = fixture.sources;
        if (fixture.kind === 'answer') {
          for (const [roleIndex, provider] of roles.entries()) {
            if (++callsStarted > plan.providerCalls) throw new Error('PILOT_CALL_LIMIT_EXCEEDED');
            const result = await selectSources(provider, fixture, roleIndex ? selection : null,
              secrets, roleIndex, fetchImpl);
            const { selection: candidate, ...metrics } = result;
            calls.push({ ...metrics, provider, model: models[provider].id, traceId,
              spanId: randomBytes(8).toString('hex'), parentSpanId: requestSpanId });
            selection = candidate;
            if (!selection) break;
          }
        }
        turns.push({ caseId: fixture.id, mode, phase, sample: 1, conversation: index + 1,
          kind: selection ? fixture.kind : 'fallback', sourceIds: selection ?? [],
          destinationIds: [selection ? fixture.destination : 'contact'],
          claimReview: 'unreviewed', privacyReview: 'unreviewed',
          durationMs: Math.ceil(performance.now() - started), traceId, requestSpanId, calls });
      }
    }
  }
  const receipt = { schemaVersion: 1, sourceRevision, execution: 'provider-pilot', turns };
  scoreEvaluation(receipt);
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [flag] = process.argv.slice(2);
  if (!flag || flag === '--plan') {
    console.log(JSON.stringify(pilotPlan(), null, 2));
  } else if (flag === '--live' && process.argv.length === 3) {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) {
      throw new Error('PILOT_REQUIRES_CHECKED_SOURCE');
    }
    const secrets = Object.fromEntries(Object.entries(keyNames).map(([provider, name]) => [provider, process.env[name]]));
    if (Object.values(secrets).some((key) => !key?.trim())) throw new Error('PILOT_CREDENTIALS_REQUIRED');
    const sourceRevision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    await mkdir(resolve(root, 'local'), { recursive: true });
    const file = await open(resolve(root, 'local/hrudhi-provider-pilot.json'), 'wx', 0o600);
    try {
      const receipt = await runPilot({ sourceRevision, secrets });
      await file.writeFile(JSON.stringify(receipt, null, 2) + '\n');
      console.log(JSON.stringify(scoreEvaluation(receipt), null, 2));
    } catch (error) {
      await file.writeFile(JSON.stringify({ status: 'failed', sourceRevision }) + '\n');
      throw error;
    } finally {
      await file.close();
    }
  } else {
    throw new Error('EXPECTED_PILOT_PLAN_OR_LIVE_FLAG');
  }
}
