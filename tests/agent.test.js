const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/agent');

async function invoke({ method = 'POST', body = {}, apiKey = 'test-key', fetchImpl } = {}) {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = global.fetch;
  if (apiKey == null) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = apiKey;
  if (fetchImpl) global.fetch = fetchImpl;

  const headers = {};
  let statusCode;
  let payload;
  const res = {
    setHeader(name, value) { headers[name] = value; return this; },
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; }
  };

  try {
    await handler({ method, body }, res);
    return { statusCode, payload, headers };
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    global.fetch = previousFetch;
  }
}

function geminiResponse(plan) {
  return async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }]
    })
  });
}

test('rejects non-POST requests', async () => {
  const result = await invoke({ method: 'GET' });
  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.Allow, 'POST');
});

test('rejects an empty task without calling Gemini', async () => {
  const result = await invoke({ body: { task: '   ' } });
  assert.equal(result.statusCode, 400);
});

test('rejects tasks over the documented length limit', async () => {
  const result = await invoke({ body: { task: 'x'.repeat(4001) } });
  assert.equal(result.statusCode, 400);
});

test('reports missing server configuration safely', async () => {
  const result = await invoke({ apiKey: null, body: { task: 'একটি কাজ পরিকল্পনা করো' } });
  assert.equal(result.statusCode, 503);
});

test('sanitizes unsupported actions and requires confirmation for supported actions', async () => {
  const plan = {
    summary: 'নিরাপদ পরিকল্পনা',
    steps: [
      { kind: 'device_action', action: { type: 'open_app', value: 'settings' } },
      { kind: 'web_action', action: { type: 'open_url', value: 'http://example.com' } },
      { kind: 'device_action', action: { type: 'sms', value: '+880 1712345678', message: 'আমি আসছি' } }
    ]
  };
  const result = await invoke({
    body: { task: 'একটি কাজ পরিকল্পনা করো' },
    fetchImpl: geminiResponse(plan)
  });

  assert.equal(result.statusCode, 200);
  const [unsupportedApp, unsafeUrl, sms] = result.payload.plan.steps;
  assert.equal(unsupportedApp.action.type, 'none');
  assert.equal(unsupportedApp.action.value, '');
  assert.equal(unsafeUrl.action.type, 'none');
  assert.equal(sms.action.type, 'sms');
  assert.equal(sms.action.message, 'আমি আসছি');
  assert.equal(sms.requires_confirmation, true);
});

test('does not return an executable action for a reason-only step', async () => {
  const result = await invoke({
    body: { task: 'কাজটি বিশ্লেষণ করো' },
    fetchImpl: geminiResponse({
      summary: 'বিশ্লেষণ',
      steps: [{ kind: 'reason', action: { type: 'dial', value: '+8801712345678' } }]
    })
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.payload.plan.steps[0].action.type, 'none');
});
