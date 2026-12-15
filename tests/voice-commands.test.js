const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVoiceDeviceCommand, normalizeVoiceText, extractWakePhraseCommand } = require('../src/voiceCommands');

test('normalizes Bengali numerals to ASCII digits', () => {
  assert.equal(normalizeVoiceText('কল করো ০১৭১২৩৪৫৬৭৮'), 'কল করো 01712345678');
});

test('recognizes common English and Bengali app launch commands', () => {
  assert.deepEqual(parseVoiceDeviceCommand('open WhatsApp'), { type: 'open_app', value: 'whatsapp' });
  assert.deepEqual(parseVoiceDeviceCommand('ইউটিউব খোলো'), { type: 'open_app', value: 'youtube' });
  assert.deepEqual(parseVoiceDeviceCommand('গুগল ম্যাপ চালু করো'), { type: 'open_app', value: 'maps' });
  assert.deepEqual(parseVoiceDeviceCommand('Launch Telegram'), { type: 'open_app', value: 'telegram' });
});

test('recognizes explicit phone call commands without placing a call', () => {
  assert.deepEqual(parseVoiceDeviceCommand('call 01712 345678'), { type: 'dial', value: '01712345678' });
  assert.deepEqual(parseVoiceDeviceCommand('০১৭১২৩৪৫৬৭৮ নম্বরে কল করো'), { type: 'dial', value: '01712345678' });
});

test('recognizes SMS only when both number and message are explicit', () => {
  assert.deepEqual(parseVoiceDeviceCommand('send sms to 01712345678 message I am on my way'), {
    type: 'sms', value: '01712345678', message: 'i am on my way'
  });
  assert.deepEqual(parseVoiceDeviceCommand('০১৭১২৩৪৫৬৭৮ নম্বরে এসএমএস পাঠাও আমি পথে আছি'), {
    type: 'sms', value: '01712345678', message: 'আমি পথে আছি'
  });
});

test('does not turn ambiguous speech into device actions', () => {
  assert.equal(parseVoiceDeviceCommand('call my brother'), null);
  assert.equal(parseVoiceDeviceCommand('open my messages'), null);
  assert.equal(parseVoiceDeviceCommand('send a message'), null);
  assert.equal(parseVoiceDeviceCommand('whatsapp'), null);
});

test('rejects invalid phone numbers and bounds SMS message length', () => {
  assert.equal(parseVoiceDeviceCommand('call 123'), null);
  const longMessage = 'x'.repeat(600);
  const action = parseVoiceDeviceCommand('send sms to 01712345678 message ' + longMessage);
  assert.equal(action.message.length, 500);
});

test('detects English and Bengali wake phrases only at the beginning of the transcript', () => {
  assert.deepEqual(extractWakePhraseCommand('Hey Maya open WhatsApp'), { phrase: 'hey maya', command: 'open whatsapp' });
  assert.deepEqual(extractWakePhraseCommand('হ্যালো মায়া ইউটিউব খোলো'), { phrase: 'হ্যালো মায়া', command: 'ইউটিউব খোলো' });
  assert.deepEqual(extractWakePhraseCommand('Hey Maya'), { phrase: 'hey maya', command: '' });
  assert.equal(extractWakePhraseCommand('আমি মায়ার সাথে কথা বলছি'), null);
  assert.equal(extractWakePhraseCommand('I was saying hey maya open WhatsApp'), null);
  assert.equal(extractWakePhraseCommand('sayhey maya open WhatsApp'), null);
});

test('recognizes explicit Android settings destinations', () => {
  assert.deepEqual(parseVoiceDeviceCommand('open accessibility settings'), { type: 'open_settings', value: 'accessibility' });
  assert.deepEqual(parseVoiceDeviceCommand('ফোনের সেটিংস খোলো'), { type: 'open_settings', value: 'general' });
});

test('recognizes English and Bengali alarm times', () => {
  assert.deepEqual(parseVoiceDeviceCommand('set alarm for 7:30 pm'), { type: 'set_alarm', value: '19:30', message: 'MAYA alarm' });
  assert.deepEqual(parseVoiceDeviceCommand('সকাল ৭টায় অ্যালার্ম দাও'), { type: 'set_alarm', value: '07:00', message: 'MAYA alarm' });
  assert.deepEqual(parseVoiceDeviceCommand('রাত ১২টায় অ্যালার্ম দাও'), { type: 'set_alarm', value: '00:00', message: 'MAYA alarm' });
});

test('recognizes English and Bengali timer durations and rejects excessive values', () => {
  assert.deepEqual(parseVoiceDeviceCommand('set timer for 10 minutes'), { type: 'set_timer', value: '600', message: 'MAYA timer' });
  assert.deepEqual(parseVoiceDeviceCommand('১০ মিনিটের টাইমার দাও'), { type: 'set_timer', value: '600', message: 'MAYA timer' });
  assert.equal(parseVoiceDeviceCommand('set timer for 25 hours'), null);
});

const { createEchoGuard, normalizeTranscript, getVoiceGuardianPolicy } = require('../src/voiceGuardian');

test('normalizes speech transcripts for echo comparison', () => {
  assert.equal(normalizeTranscript('  হ্যালো, MAYA!  '), 'হ্যালো maya');
});
test('Echo Guard suppresses repeated final transcripts inside its time window', () => {
  const guard = createEchoGuard({ windowMs: 2000 });
  assert.equal(guard.accept('Open WhatsApp', 1000), true);
  assert.equal(guard.accept('open whatsapp!', 1800), false);
  assert.equal(guard.accept('open whatsapp', 4100), true);
  assert.equal(guard.accept('Open WhatsApp', 4200), false);
  guard.reset();
  assert.equal(guard.accept('Open WhatsApp', 4300), true);
});
test('Echo Guard allows different commands and rejects empty transcripts', () => {
  const guard = createEchoGuard();
  assert.equal(guard.accept('', 1000), false);
  assert.equal(guard.accept('Open WhatsApp', 1100), true);
  assert.equal(guard.accept('Open YouTube', 1200), true);
});
test('Voice Guardian keeps device actions behind explicit user confirmation', () => {
  assert.deepEqual(getVoiceGuardianPolicy({ type: 'dial' }), { isDeviceAction: true, isSensitive: true, requiresUserConfirmation: true, biometricSpeakerVerificationAvailable: false });
  assert.equal(getVoiceGuardianPolicy({ type: 'open_app' }).requiresUserConfirmation, true);
  assert.equal(getVoiceGuardianPolicy({ type: 'chat' }).isDeviceAction, false);
});


test('recognizes allowlisted Android accessibility navigation commands', () => {
  assert.deepEqual(parseVoiceDeviceCommand('go back'), { type: 'accessibility_global_action', value: 'back' });
  assert.deepEqual(parseVoiceDeviceCommand('হোমে যাও'), { type: 'accessibility_global_action', value: 'home' });
  assert.deepEqual(parseVoiceDeviceCommand('show notifications'), { type: 'accessibility_global_action', value: 'notifications' });
  assert.deepEqual(parseVoiceDeviceCommand('open quick settings'), { type: 'accessibility_global_action', value: 'quick_settings' });
  assert.deepEqual(parseVoiceDeviceCommand('show recent apps'), { type: 'accessibility_global_action', value: 'recents' });
});
