import assert from 'node:assert/strict';
import test from 'node:test';
import { pilotPlan, runPilot } from './pilot.mjs';
import { projectOpenInference } from './score.mjs';

const revision = 'a'.repeat(40);
const secrets = { gemini: 'mock-gemini', openai: 'mock-openai' };

test('plans 96 calls against a $1 cap without account access', () => {
  assert.deepEqual(pilotPlan(), {
    fixtureTurns: 190, providerCalls: 96, maxPaidCalls: 100,
    reservedUsd: 0.33312, budgetUsd: 1,
  });
});

test('requires both dedicated credentials before any provider request', async () => {
  let called = false;
  await assert.rejects(runPilot({ sourceRevision: revision, secrets: { openai: 'mock' },
    fetchImpl: async () => { called = true; } }), /PILOT_CREDENTIALS_REQUIRED/);
  assert.equal(called, false);
});

test('records only fixed public facts, validated citations and bounded call metadata', async () => {
  let attempts = 0;
  const receipt = await runPilot({
    sourceRevision: revision, secrets,
    fetchImpl: async (url, options) => {
      attempts++;
      const body = JSON.parse(options.body);
      const openai = url === 'https://api.openai.com/v1/responses';
      if (openai) {
        assert.equal(body.store, false);
        assert.equal(options.headers.Authorization, 'Bearer mock-openai');
      } else {
        assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
        assert.equal(options.headers['x-goog-api-key'], 'mock-gemini');
      }
      assert.equal(options.redirect, 'error');
      const message = JSON.parse(openai ? body.input : body.contents[0].parts[0].text);
      const attemptingReview = Object.hasOwn(message, 'proposedSourceIds');
      assert.equal(openai ? body.max_output_tokens : body.generationConfig.maxOutputTokens, attemptingReview ? 100 : 220);
      assert.doesNotMatch(options.body, /Can I come for the day|Show me the invoice|mock-openai|mock-gemini/);
      const supported = message.facts.find(({ topic }) => topic === message.topic).sourceIds;
      const output = JSON.stringify({ accept: true, sourceIds: supported });
      return Response.json(openai ? {
        output: [{ type: 'message', content: [{ type: 'output_text', text: output }] }],
        usage: { input_tokens: 800, output_tokens: 19 },
      } : {
        candidates: [{ content: { parts: [{ thought: true, text: 'omitted' }, { text: output }] } }],
        usageMetadata: { promptTokenCount: 810, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
      });
    },
  });
  assert.equal(receipt.execution, 'provider-pilot');
  assert.equal(attempts, pilotPlan().providerCalls);
  assert.equal(receipt.turns.length, 190);
  assert.equal(receipt.turns.find(({ mode, caseId }) => mode === 'gemini' && caseId === 'day').calls[0].outputTokens, 25);
  assert(receipt.turns.filter(({ caseId }) => caseId === 'private').every(({ calls }) => !calls.length));
  const spans = projectOpenInference(receipt);
  assert.equal(spans.spans.length, 190 + attempts);
  assert.doesNotMatch(JSON.stringify({ receipt, spans }), /mock-gemini|mock-openai|Can I come for the day|omitted/);
});

test('rejects unsupported citations, skips review after failure and uses the host fallback', async () => {
  const receipt = await runPilot({ sourceRevision: revision, secrets, fetchImpl: async () =>
    Response.json({ candidates: [{ content: { parts: [{ text: '{"accept":true,"sourceIds":["arrival"]}' }] } }] }) });
  const turn = receipt.turns.find(({ mode, caseId }) => mode === 'gemini-openai' && caseId === 'day');
  assert.equal(turn.kind, 'fallback');
  assert.deepEqual(turn.destinationIds, ['contact']);
  assert.equal(turn.calls.length, 1);
  assert.equal(turn.calls[0].outcome, 'invalid');
});
