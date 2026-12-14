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

test('detects English and Bengali wake phrases and extracts a following command', () => {
  assert.deepEqual(extractWakePhraseCommand('Hey Maya open WhatsApp'), { phrase: 'hey maya', command: 'open whatsapp' });
  assert.deepEqual(extractWakePhraseCommand('হ্যালো মায়া ইউটিউব খোলো'), { phrase: 'হ্যালো মায়া', command: 'ইউটিউব খোলো' });
  assert.deepEqual(extractWakePhraseCommand('আমি মায়ার সাথে কথা বলছি'), null);
});
