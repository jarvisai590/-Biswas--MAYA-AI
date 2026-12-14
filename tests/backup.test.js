const test = require('node:test');
const assert = require('node:assert/strict');
const { createMayaBackup, parseMayaBackup } = require('../src/backup');

test('backup round-trips supported MAYA data without leaking unrelated fields', () => {
  const input = {
    messages: [{ from: 'you', text: 'Hello' }, { from: 'maya', text: 'Hi' }, { from: 'system', text: 'ignore' }],
    notes: [{ id: 'cloud-id', title: 'Plan', content: 'Build MAYA', createdAt: '2026-12-14T00:00:00.000Z' }],
    memories: [{ id: 'private-id', text: 'বাংলা পছন্দ', createdAt: '2026-12-14T00:00:00.000Z' }],
    character: { name: 'MAYA', tone: 'kind', instructions: 'Be helpful', hidden: 'not exported' },
    skills: [{ id: 'voice', name: 'Voice', description: 'Speech', enabled: true }, { id: 'custom-writing', name: 'Writing', description: 'Style guide', enabled: true, custom: true, instructions: '# Style\n- Keep it concise' }],
    macros: [{ id: 'macro-morning', name: 'Morning routine', task: 'Open calendar and summarize my day', createdAt: '2026-12-14T00:00:00.000Z' }],
    voiceEnabled: false,
    voiceLanguage: 'en-US'
  };
  const backup = createMayaBackup(input, new Date('2026-12-14T00:00:00.000Z'));
  const parsed = JSON.parse(backup);
  assert.equal(parsed.format, 'maya-ai-backup');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.data.messages.length, 2);
  assert.equal(parsed.data.character.hidden, undefined);
  assert.equal(parsed.data.notes[0].id, undefined);
  const restored = parseMayaBackup(backup, new Date('2026-12-15T00:00:00.000Z'));
  assert.deepEqual(restored.messages, input.messages.slice(0, 2));
  assert.equal(restored.notes[0].title, 'Plan');
  assert.equal(restored.notes[0].id.startsWith('backup-note-'), true);
  assert.equal(restored.memories[0].text, 'বাংলা পছন্দ');
  assert.equal(restored.preferences.voiceEnabled, false);
  assert.equal(restored.preferences.voiceLanguage, 'en-US');
  const custom = restored.skills.find(skill => skill.id === 'custom-writing');
  assert.equal(custom.custom, true);
  assert.equal(custom.instructions, '# Style\n- Keep it concise');
  assert.equal(restored.macros[0].name, 'Morning routine');
  assert.equal(restored.macros[0].task, 'Open calendar and summarize my day');
  assert.equal(restored.macros[0].id.startsWith('backup-macro-'), true);
});

test('restore rejects malformed and unsupported backups', () => {
  assert.throws(() => parseMayaBackup('{bad json'), /JSON format/);
  assert.throws(() => parseMayaBackup(JSON.stringify({ format: 'other', version: 1, data: {} })), /সমর্থিত MAYA backup/);
  assert.throws(() => parseMayaBackup(''), /খালি/);
});

test('restore bounds record counts and removes invalid records', () => {
  const backup = JSON.stringify({
    format: 'maya-ai-backup', version: 1,
    data: {
      messages: Array.from({ length: 130 }, (_, i) => ({ from: 'you', text: String(i) })).concat([{ from: 'system', text: 'bad' }]),
      notes: Array.from({ length: 230 }, (_, i) => ({ title: 'N' + i, content: 'note' })),
      memories: Array.from({ length: 120 }, (_, i) => ({ text: 'M' + i })),
      skills: [{ id: '../unsafe', name: 'bad' }, { id: 'notes', name: 'Notes', enabled: false }]
    }
  });
  const restored = parseMayaBackup(backup);
  assert.equal(restored.messages.length, 100);
  assert.equal(restored.notes.length, 200);
  assert.equal(restored.memories.length, 100);
  assert.deepEqual(restored.skills.map(skill => skill.id), ['notes']);
  assert.equal(restored.skills[0].enabled, false);
});

test('restore rejects oversized payloads', () => {
  assert.throws(() => parseMayaBackup(' '.repeat(2 * 1024 * 1024 + 1)), /2 MB/);
});


test('export rejects backups larger than the restore limit', () => {
  assert.throws(() => createMayaBackup({ messages: Array.from({ length: 100 }, () => ({ from: 'you', text: 'x'.repeat(8000) })), notes: Array.from({ length: 200 }, () => ({ title: 'N', content: 'y'.repeat(10000) })) }), /2 MB/);
});
