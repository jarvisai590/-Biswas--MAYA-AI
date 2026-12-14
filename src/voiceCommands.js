const DIGITS = { '০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9' };

function normalizeVoiceText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[০-৯]/g, digit => DIGITS[digit])
    .replace(/[।!?.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const APP_ALIASES = [
  { app: 'youtube', aliases: ['youtube', 'you tube', 'ইউটিউব'] },
  { app: 'whatsapp', aliases: ['whatsapp', 'হোয়াটসঅ্যাপ', 'হোয়াটসঅ্যাপ', 'ওয়াটসঅ্যাপ', 'হোয়াটস এপ'] },
  { app: 'instagram', aliases: ['instagram', 'ইনস্টাগ্রাম'] },
  { app: 'telegram', aliases: ['telegram', 'টেলিগ্রাম'] },
  { app: 'maps', aliases: ['google maps', 'maps', 'map', 'গুগল ম্যাপ', 'ম্যাপ', 'মানচিত্র'] },
  { app: 'chrome', aliases: ['chrome', 'google chrome', 'ক্রোম'] },
  { app: 'facebook', aliases: ['facebook', 'ফেসবুক'] },
  { app: 'gmail', aliases: ['gmail', 'জিমেইল'] }
];

const WAKE_PHRASES = ['hey maya', 'hello maya', 'হেই মায়া', 'হ্যালো মায়া', 'এই মায়া'];

function extractWakePhraseCommand(input) {
  const normalized = normalizeVoiceText(input);
  const phrase = WAKE_PHRASES.find(item => normalized.includes(item));
  if (!phrase) return null;
  return {
    phrase,
    command: normalized.slice(normalized.indexOf(phrase) + phrase.length).trim()
  };
}

function cleanNumber(value) {
  return String(value || '').replace(/[\s().-]/g, '');
}

function validNumber(value) {
  return /^\+?[0-9]{5,18}$/.test(cleanNumber(value));
}

/**
 * Converts only clear, allowlisted spoken phone commands into device actions.
 * Ambiguous speech returns null and is sent to MAYA chat instead.
 */
function parseVoiceDeviceCommand(input) {
  const command = normalizeVoiceText(input);
  if (!command) return null;

  let appPhrase = command
    .replace(/^(?:please\s+)?(?:open|launch|start)\s+/, '')
    .replace(/^(?:দয়া করে\s+)?/, '')
    .replace(/\s+(?:please|now)$/, '')
    .replace(/\s+(?:খোলো|চালু করো|ওপেন করো)$/, '')
    .trim();
  const app = APP_ALIASES.find(item => item.aliases.includes(appPhrase));
  if (app && (command !== appPhrase || /(?:open|launch|start|খোলো|চালু করো|ওপেন করো)/.test(command))) {
    return { type: 'open_app', value: app.app };
  }

  const callPatterns = [
    /^(?:please\s+)?(?:call|dial)\s+([+0-9][0-9\s().-]{4,22})$/,
    /^(?:কল করো|ফোন করো|কল দাও)\s*([+0-9][0-9\s().-]{4,22})$/,
    /^([+0-9][0-9\s().-]{4,22})\s*(?:নম্বরে\s*)?(?:কল করো|ফোন করো)$/
  ];
  for (const pattern of callPatterns) {
    const match = command.match(pattern);
    if (match && validNumber(match[1])) return { type: 'dial', value: cleanNumber(match[1]) };
  }

  const smsPatterns = [
    /^(?:send sms|send text|text)\s+to\s+([+0-9][0-9\s().-]{4,22})\s+(?:message|saying)\s+(.+)$/,
    /^([+0-9][0-9\s().-]{4,22})\s*নম্বরে\s*(?:এসএমএস|sms|মেসেজ)\s*(?:পাঠাও|দাও)\s*(.+)$/,
    /^(?:এসএমএস|sms|মেসেজ)\s*পাঠাও\s*([+0-9][0-9\s().-]{4,22})\s*(?:বার্তা|মেসেজ)?\s*(.+)$/
  ];
  for (const pattern of smsPatterns) {
    const match = command.match(pattern);
    if (match && validNumber(match[1]) && match[2].trim()) {
      return { type: 'sms', value: cleanNumber(match[1]), message: match[2].trim().slice(0, 500) };
    }
  }
  return null;
}

module.exports = { parseVoiceDeviceCommand, normalizeVoiceText, extractWakePhraseCommand };
