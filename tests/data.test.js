const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/data');

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const conversationId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

async function invoke({ body = {}, fetchImpl } = {}) {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_ANON_KEY;
  const oldFetch = global.fetch;
  process.env.SUPABASE_URL = 'https://maya-test.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';
  global.fetch = fetchImpl;

  let statusCode;
  let payload;
  const res = {
    setHeader() { return this; },
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; }
  };

  try {
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer user-access-token' },
      query: { table: 'messages' },
      body
    }, res);
    return { statusCode, payload };
  } finally {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = oldKey;
    global.fetch = oldFetch;
  }
}

function authResponse() {
  return { ok: true, json: async () => ({ id: userId }) };
}

test('rejects a chat message without a valid conversation id', async () => {
  let calls = 0;
  const result = await invoke({
    body: { role: 'user', content: 'hello' },
    fetchImpl: async () => { calls += 1; return authResponse(); }
  });
  assert.equal(result.statusCode, 400);
  assert.equal(calls, 1);
});

test('rejects attaching a message to another account conversation', async () => {
  let calls = 0;
  const result = await invoke({
    body: { conversation_id: conversationId, role: 'user', content: 'hello' },
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return authResponse();
      return { ok: true, json: async () => [] };
    }
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.payload.error, /does not belong/);
  assert.equal(calls, 2);
});

test('stores a message only after confirming the conversation belongs to the signed-in user', async () => {
  let calls = 0;
  let insertedRecord;
  const result = await invoke({
    body: { conversation_id: conversationId, role: 'user', content: 'hello' },
    fetchImpl: async (url, options = {}) => {
      calls += 1;
      if (calls === 1) return authResponse();
      if (calls === 2) {
        assert.match(String(url), /conversations/);
        assert.match(String(url), new RegExp(userId));
        return { ok: true, json: async () => [{ id: conversationId }] };
      }
      insertedRecord = JSON.parse(options.body);
      return { ok: true, json: async () => [{ id: 'message-id' }] };
    }
  });
  assert.equal(result.statusCode, 201);
  assert.equal(calls, 3);
  assert.equal(insertedRecord.user_id, userId);
  assert.equal(insertedRecord.conversation_id, conversationId);
});
