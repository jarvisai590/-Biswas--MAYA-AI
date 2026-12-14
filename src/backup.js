const FORMAT = 'maya-ai-backup';
const VERSION = 1;
const MAX_BACKUP_CHARS = 2 * 1024 * 1024;

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

function cleanDate(value, fallback) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : fallback;
}

function createMayaBackup(state, now = new Date()) {
  const timestamp = now.toISOString();
  const messages = (Array.isArray(state.messages) ? state.messages : [])
    .filter(item => item && (item.from === 'you' || item.from === 'maya') && typeof item.text === 'string')
    .slice(-100)
    .map(item => ({ from: item.from, text: cleanText(item.text, 8000) }));
  const notes = (Array.isArray(state.notes) ? state.notes : []).slice(0, 200).map(item => ({
    title: cleanText(item?.title, 160),
    content: cleanText(item?.content, 10000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  }));
  const memories = (Array.isArray(state.memories) ? state.memories : []).slice(0, 100).map(item => ({
    text: cleanText(item?.text, 2000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  })).filter(item => item.text.trim());
  const skills = (Array.isArray(state.skills) ? state.skills : []).slice(0, 40).map(item => ({
    id: cleanText(item?.id, 40),
    name: cleanText(item?.name, 80),
    description: cleanText(item?.description, 240),
    enabled: item?.enabled !== false,
    custom: item?.custom === true,
    instructions: item?.custom === true ? cleanText(item?.instructions, 1200) : ''
  })).filter(item => /^[a-z0-9_-]{1,40}$/i.test(item.id) && item.name);
  const macros = (Array.isArray(state.macros) ? state.macros : []).slice(0, 50).map(item => ({
    id: cleanText(item?.id, 60),
    name: cleanText(item?.name, 60),
    task: cleanText(item?.task, 1000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  })).filter(item => /^[a-z0-9_-]{1,60}$/i.test(item.id) && item.name && item.task);
  const character = state.character && typeof state.character === 'object' ? {
    name: cleanText(state.character.name, 40),
    tone: cleanText(state.character.tone, 160),
    instructions: cleanText(state.character.instructions, 500)
  } : {};
  const backup = JSON.stringify({
    format: FORMAT,
    version: VERSION,
    createdAt: timestamp,
    data: {
      messages,
      notes,
      memories,
      character,
      skills,
      macros,
      preferences: {
        voiceEnabled: state.voiceEnabled !== false,
        voiceLanguage: state.voiceLanguage === 'en-US' ? 'en-US' : 'bn-BD'
      }
    }
  }, null, 2);
  if (backup.length > MAX_BACKUP_CHARS) throw new Error('Backup 2 MB-এর বেশি; export করার আগে কিছু পুরোনো Chat বা Note কমাও।');
  return backup;
}

function parseMayaBackup(input, now = new Date()) {
  if (typeof input !== 'string') throw new Error('Backup JSON খালি।');
  if (input.length > MAX_BACKUP_CHARS) throw new Error('Backup 2 MB-এর বেশি; ছোট backup ব্যবহার করো।');
  if (!input.trim()) throw new Error('Backup JSON খালি।');
  let parsed;
  try { parsed = JSON.parse(input); } catch { throw new Error('JSON format সঠিক নয়।'); }
  if (!parsed || parsed.format !== FORMAT || parsed.version !== VERSION || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('এটি সমর্থিত MAYA backup নয়।');
  }
  const data = parsed.data;
  const timestamp = now.toISOString();
  const messages = (Array.isArray(data.messages) ? data.messages : [])
    .filter(item => item && (item.from === 'you' || item.from === 'maya') && typeof item.text === 'string')
    .slice(-100)
    .map(item => ({ from: item.from, text: cleanText(item.text, 8000) }));
  const notes = (Array.isArray(data.notes) ? data.notes : []).slice(0, 200).map((item, index) => ({
    id: 'backup-note-' + now.getTime() + '-' + index,
    title: cleanText(item?.title, 160) || 'Restored note',
    content: cleanText(item?.content, 10000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  }));
  const memories = (Array.isArray(data.memories) ? data.memories : []).slice(0, 100).map((item, index) => ({
    id: 'backup-memory-' + now.getTime() + '-' + index,
    text: cleanText(item?.text, 2000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  })).filter(item => item.text.trim());
  const macros = (Array.isArray(data.macros) ? data.macros : []).slice(0, 50).map((item, index) => ({
    id: 'backup-macro-' + now.getTime() + '-' + index,
    name: cleanText(item?.name, 60),
    task: cleanText(item?.task, 1000),
    createdAt: cleanDate(item?.createdAt, timestamp)
  })).filter(item => item.name && item.task);
  const rawCharacter = data.character && typeof data.character === 'object' ? data.character : {};
  const character = {
    name: cleanText(rawCharacter.name, 40),
    tone: cleanText(rawCharacter.tone, 160),
    instructions: cleanText(rawCharacter.instructions, 500)
  };
  const skills = (Array.isArray(data.skills) ? data.skills : []).slice(0, 40).map(item => ({
    id: cleanText(item?.id, 40),
    name: cleanText(item?.name, 80),
    description: cleanText(item?.description, 240),
    enabled: item?.enabled !== false,
    custom: item?.custom === true,
    instructions: item?.custom === true ? cleanText(item?.instructions, 1200) : ''
  })).filter(item => /^[a-z0-9_-]{1,40}$/i.test(item.id) && item.name);
  const rawPreferences = data.preferences && typeof data.preferences === 'object' ? data.preferences : {};
  return {
    messages,
    notes,
    memories,
    character,
    skills,
    macros,
    preferences: {
      voiceEnabled: typeof rawPreferences.voiceEnabled === 'boolean' ? rawPreferences.voiceEnabled : undefined,
      voiceLanguage: rawPreferences.voiceLanguage === 'en-US' || rawPreferences.voiceLanguage === 'bn-BD' ? rawPreferences.voiceLanguage : undefined
    }
  };
}

module.exports = { createMayaBackup, parseMayaBackup };
