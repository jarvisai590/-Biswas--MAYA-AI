const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanPlan } = require('../api/agent');
const { createEchoGuard, normalizeTranscript, getVoiceGuardianPolicy } = require('../src/voiceGuardian');

test('agent plan limits steps and requires confirmation for device actions', () => {
  const plan = cleanPlan({
    summary: 'Call a contact',
    steps: [
      { kind: 'device_action', title: 'Open dialer', action: { type: 'dial', value: '+8801712345678' } },
      { kind: 'reason', title: 'Explain', action: { type: 'dial', value: '+8801712345678' } }
    ]
  });
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.steps[0].action.type, 'dial');
  assert.equal(plan.steps[0].requires_confirmation, true);
  assert.equal(plan.steps[1].action.type, 'none');
});

test('agent plan rejects private, non-HTTPS and malformed URLs', () => {
  for (const value of ['http://example.com', 'https://127.0.0.1/admin', 'https://192.168.1.2/', 'not-a-url']) {
    const plan = cleanPlan({ steps: [{ kind: 'web_action', action: { type: 'open_url', value } }] });
    assert.equal(plan.steps[0].action.type, 'none', value);
  }
  const safe = cleanPlan({ steps: [{ kind: 'web_action', action: { type: 'open_url', value: 'https://example.com/path' } }] });
  assert.equal(safe.steps[0].action.type, 'open_url');
});

test('agent plan rejects SMS without an explicit message and invalid timer ranges', () => {
  const plan = cleanPlan({ steps: [
    { kind: 'device_action', action: { type: 'sms', value: '+8801712345678' } },
    { kind: 'device_action', action: { type: 'set_timer', value: '86401' } }
  ] });
  assert.equal(plan.steps[0].action.type, 'none');
  assert.equal(plan.steps[1].action.type, 'none');
});

test('agent plan caps the number of steps at eight', () => {
  const plan = cleanPlan({ steps: Array.from({ length: 12 }, (_, i) => ({ title: String(i), kind: 'reason' })) });
  assert.equal(plan.steps.length, 8);
});

test('echo guard rejects repeated normalized transcript inside its window', () => {
  const guard = createEchoGuard({ windowMs: 1000 });
  assert.equal(guard.accept('হ্যালো মায়া!', 100), true);
  assert.equal(guard.accept('হ্যালো   মায়া', 500), false);
  assert.equal(guard.accept('হ্যালো মায়া', 1600), true);
  guard.reset();
  assert.equal(guard.accept('হ্যালো মায়া', 1300), true);
});

test('voice guardian never claims biometric speaker verification', () => {
  const policy = getVoiceGuardianPolicy({ type: 'sms' });
  assert.equal(policy.isSensitive, true);
  assert.equal(policy.requiresUserConfirmation, true);
  assert.equal(policy.biometricSpeakerVerificationAvailable, false);
  assert.equal(normalizeTranscript('  MAYA!  '), 'maya');
});
