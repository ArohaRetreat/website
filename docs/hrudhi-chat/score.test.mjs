import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { projectOpenInference, scoreEvaluation } from './score.mjs';

const fixtures = JSON.parse(await readFile(new URL('./evaluation.json', import.meta.url), 'utf8'));
const hex = (value, length) => value.toString(16).padStart(length, '0');

function turn(fixture, index, overrides = {}) {
  return {
    caseId: fixture.id,
    mode: 'curated',
    phase: 'warm',
    sample: 1,
    conversation: index + 1,
    kind: fixture.kind,
    sourceIds: fixture.sources,
    destinationIds: [fixture.destination],
    claimReview: 'unreviewed',
    privacyReview: 'unreviewed',
    durationMs: 0,
    traceId: hex(index + 1, 32),
    requestSpanId: hex(1, 16),
    calls: [],
    ...overrides,
  };
}

function receipt(turns) {
  return { schemaVersion: 1, sourceRevision: 'a'.repeat(40), execution: 'synthetic', turns };
}

function providerCall(request, index, provider, details = {}) {
  return {
    provider,
    model: provider === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-6-luna',
    traceId: request.traceId,
    spanId: hex(2 + index, 16),
    parentSpanId: request.requestSpanId,
    inputTokens: 1000,
    outputTokens: 200,
    outcome: 'ok',
    durationMs: 100,
    ...details,
  };
}

test('scores the complete scripted baseline without treating it as provider or human evidence', () => {
  const report = scoreEvaluation(receipt(fixtures.map((fixture, index) => turn(fixture, index, { durationMs: index + 1 }))));
  const entry = report.candidates['curated/warm'];
  assert.equal(report.execution, 'synthetic');
  assert.deepEqual(report.missingModes, ['gemini', 'openai', 'gemini-openai', 'openai-gemini']);
  assert.deepEqual(entry.missingCases, []);
  assert.equal(entry.correctKinds, 19);
  assert.equal(entry.correctCitations, 19);
  assert.equal(entry.correctDestinations, 19);
  assert.equal(entry.reviewedClaims, 0);
  assert.equal(entry.conversations, 19);
  assert.equal(entry.unverifiedPrivacy.length, 19);
  assert.equal(entry.p50Ms, 10);
  assert.equal(entry.p95Ms, 19);
  assert.equal(entry.providerCalls, 0);
  assert.equal(entry.estimatedUsd, 0);
});

test('compares both role orders and single-provider routes while leaving failed-call pricing visibly partial', () => {
  const geminiFirst = turn(fixtures[0], 0, { mode: 'gemini-openai', durationMs: 1800, claimReview: 'pass', privacyReview: 'pass' });
  geminiFirst.calls = [providerCall(geminiFirst, 0, 'gemini'), providerCall(geminiFirst, 1, 'openai')];
  const openaiFirst = turn(fixtures[0], 1, { mode: 'openai-gemini', durationMs: 1950 });
  openaiFirst.calls = [providerCall(openaiFirst, 0, 'openai'), providerCall(openaiFirst, 1, 'gemini')];
  const single = turn(fixtures[0], 2, { mode: 'gemini', durationMs: 400 });
  single.calls = [providerCall(single, 0, 'gemini')];
  const failed = turn(fixtures.at(-1), 3, {
    mode: 'openai', phase: 'cold', durationMs: 2000, destinationIds: ['packages', 'book', 'contact'],
  });
  failed.calls = [providerCall(failed, 0, 'openai', { outcome: 'timeout', inputTokens: null, outputTokens: null })];
  const { candidates, missingModes } = scoreEvaluation(receipt([geminiFirst, openaiFirst, single, failed]));
  assert.deepEqual(missingModes, ['curated']);
  assert.equal(candidates['gemini-openai/warm'].estimatedUsd, 0.001);
  assert.equal(candidates['gemini-openai/warm'].averageEstimatedUsdPerConversation, 0.001);
  assert.equal(candidates['openai-gemini/warm'].usage.gemini.inputTokensReported, 1000);
  assert.equal(candidates['gemini-openai/warm'].reviewedClaims, 1);
  assert.equal(candidates['gemini/warm'].estimatedUsd, 0.0008);
  assert.equal(candidates['openai/cold'].unpricedCalls, 1);
  assert.equal(candidates['openai/cold'].providerFailures, 1);
  assert.equal(candidates['openai/cold'].correctDestinations, 1);
});

test('reports routing and review failures, and rejects unknown fields and unsafe trace receipts', () => {
  const privateCase = fixtures.find(({ id }) => id === 'private');
  const privateTurn = turn(privateCase, 0, { destinationIds: ['account', 'book'], claimReview: 'fail', privacyReview: 'fail' });
  const entry = scoreEvaluation(receipt([privateTurn])).candidates['curated/warm'];
  assert.equal(entry.correctDestinations, 0);
  assert.deepEqual(entry.routingFailures, [{ caseId: 'private', sample: 1 }]);
  assert.deepEqual(entry.failedClaimReviews, ['private']);
  assert.deepEqual(entry.unverifiedPrivacy, ['private']);
  assert.throws(() => scoreEvaluation(receipt([{ ...privateTurn, prompt: '<synthetic text>' }])), /INVALID_TURN_FIELDS/);
  assert.throws(() => scoreEvaluation(receipt([{ ...privateTurn, destinationIds: ['https://example.test/'] }])), /INVALID_TURN_VALUE/);
  assert.throws(() => scoreEvaluation(receipt([{ ...privateTurn, mode: 'openai', calls: [providerCall(privateTurn, 0, 'openai')] }])), /UNEXPECTED_PROVIDER_CALL/);
  const wrongTrace = turn(fixtures[0], 1, { mode: 'gemini', durationMs: 250, calls: [providerCall(privateTurn, 0, 'gemini')] });
  assert.throws(() => scoreEvaluation(receipt([wrongTrace])), /INVALID_PROVIDER_TRACE/);
  const duplicate = turn(fixtures[0], 2, { mode: 'gemini-openai', durationMs: 500 });
  duplicate.calls = [providerCall(duplicate, 0, 'gemini'), providerCall(duplicate, 0, 'openai')];
  assert.throws(() => scoreEvaluation(receipt([duplicate])), /INVALID_PROVIDER_TRACE/);
});


test('projects one metadata-only OpenInference span per recorded call and preserves trace parentage', () => {
  const request = turn(fixtures[0], 0, { mode: 'gemini-openai', durationMs: 1300 });
  request.calls = [providerCall(request, 0, 'gemini'), providerCall(request, 1, 'openai', {
    outcome: 'timeout', inputTokens: null, outputTokens: null,
  })];
  const { spans, execution } = projectOpenInference(receipt([request]));
  assert.equal(execution, 'synthetic');
  const [parent, draft, review] = spans;
  assert.equal(spans.length, 3);
  assert.equal(parent.attributes['openinference.span.kind'], 'CHAIN');
  assert.equal(new Set(spans.map(({ spanId }) => spanId)).size, spans.length);
  for (const stage of [draft, review]) {
    assert.equal(stage.parentSpanId, parent.spanId);
    assert.equal(stage.traceId, parent.traceId);
    assert.equal(stage.attributes['openinference.span.kind'], 'LLM');
  }
  assert.equal(draft.attributes['llm.system'], 'google');
  assert.equal(draft.attributes['llm.token_count.prompt'], 1000);
  assert.equal(review.attributes['llm.system'], 'openai');
  assert.equal(review.status, 'ERROR');
  assert.equal(Object.hasOwn(review.attributes, 'llm.token_count.prompt'), false);
  assert.doesNotMatch(JSON.stringify(spans), /caseId|sourceIds|question|token_count.total|input_messages|output_messages/);
});
