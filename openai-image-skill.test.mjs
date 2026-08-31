import assert from 'node:assert/strict';
import test from 'node:test';

import { ATLAS_DEFAULT_MODEL, atlasGenerate } from './openai-image-skill.mjs';

test('Atlas submission happens once before bounded result polling', async () => {
  const calls = [];
  const responses = [
    { code: 200, data: { id: 'pred-1', status: 'queued', urls: { result: '/api/v1/model/result/pred-1' } } },
    { code: 200, data: { id: 'pred-1', status: 'processing' } },
    { code: 200, data: { id: 'pred-1', status: 'succeeded', outputs: ['https://cdn.example/image.jpeg'] } },
  ];
  const request = async (method, path, body) => {
    calls.push({ method, path, body });
    return responses.shift();
  };

  const output = await atlasGenerate('a lighthouse', ATLAS_DEFAULT_MODEL, '1024x1024', request, async () => {});

  assert.equal(output, 'https://cdn.example/image.jpeg');
  assert.deepEqual(calls.map(call => call.method), ['POST', 'GET', 'GET']);
  assert.equal(calls[0].body.model, ATLAS_DEFAULT_MODEL);
  assert.equal(calls[0].body.prompt, 'a lighthouse');
  assert.equal(calls[0].body.size, '1024*1024');
  assert.equal(calls[1].path, '/api/v1/model/result/pred-1');
});

test('Atlas does not retry a failed generation submission', async () => {
  let calls = 0;
  const request = async () => {
    calls += 1;
    throw new Error('HTTP 503: unavailable');
  };

  await assert.rejects(
    atlasGenerate('a lighthouse', ATLAS_DEFAULT_MODEL, '1024x1024', request, async () => {}),
    /HTTP 503/,
  );
  assert.equal(calls, 1);
});
