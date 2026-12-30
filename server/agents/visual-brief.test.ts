import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanVisualBrief } from './orchestrator.ts';

test('visual brief cleans whitespace, quotes and overlong output', () => {
  const cleaned = cleanVisualBrief('  "A silicon wafer rests   beside a stack of export-license binders on a steel desk under cold light."  ');
  assert.equal(cleaned, 'A silicon wafer rests beside a stack of export-license binders on a steel desk under cold light.');

  const long = cleanVisualBrief('A'.repeat(800));
  assert.ok(long && long.length <= 450 && long.endsWith('…'));
});

test('visual brief rejects empty, chatbot-style and non-string responses', () => {
  assert.equal(cleanVisualBrief(''), null);
  assert.equal(cleanVisualBrief('too short'), null);
  assert.equal(cleanVisualBrief('As an AI, I cannot describe this scene in the requested format.'), null);
  assert.equal(cleanVisualBrief({ brief: 'a scene' }), null);
  assert.equal(cleanVisualBrief(undefined), null);
});
