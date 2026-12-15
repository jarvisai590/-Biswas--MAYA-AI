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

/**
 * Only accept a wake phrase at the beginning of a recognition result.
 * This avoids waking MAYA when the user merely mentions "Hey Maya" mid-sentence.
 */
function extractWakePhraseCommand(input) {
  const normalized = normalizeVoiceText(input);
  const phrase = WAKE_PHRASES.find(item => normalized === item || normalized.startsWith(item + ' '));
  if (!phrase) return null;
  return {
    phrase,
    command: normalized.slice(phrase.length).trim()
  };
}

function formatClockTime(hourValue, minuteValue, period) {
  let hour = Number(hourValue);
  const minute = Number(minuteValue || 0);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const suffix = String(period || '').toLowerCase();
  if (suffix === 'am' || suffix === 'pm') {
    if (hour < 1 || hour > 12) return null;
    if (suffix === 'am' && hour === 12) hour = 0;
    else if (suffix === 'pm' && hour < 12) hour += 12;
  } else if (['দুপুর','বিকাল','সন্ধ্যা','রাত'].includes(suffix)) {
    if (hour < 1 || hour > 12) return null;
    if (suffix === 'রাত' && hour === 12) hour = 0;
    else if (hour < 12) hour += 12;
  } else if (suffix === 'সকাল') {
    if (hour < 1 || hour > 12) return null;
    if (hour === 12) hour = 0;
  }
  if (hour < 0 || hour > 23) return null;
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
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

  const navigationCommands = [
    { keys: ['go back', 'press back', 'পেছনে যাও', 'ব্যাক করো'], value: 'back' },
    { keys: ['go home', 'press home', 'হোমে যাও'], value: 'home' },
    { keys: ['show recent apps', 'open recent apps', 'সাম্প্রতিক অ্যাপ দেখাও'], value: 'recents' },
    { keys: ['show notifications', 'open notification panel', 'নোটিফিকেশন দেখাও'], value: 'notifications' },
    { keys: ['open quick settings', 'show quick settings', 'কুইক সেটিংস খোলো'], value: 'quick_settings' }
  ];
  const navigationCommand = navigationCommands.find(item => item.keys.includes(command));
  if (navigationCommand) return { type: 'accessibility_global_action', value: navigationCommand.value };

  const settingsCommands = [
    { keys: ['open android settings', 'open phone settings', 'ফোনের সেটিংস খোলো', 'অ্যান্ড্রয়েড সেটিংস খোলো'], value: 'general' },
    { keys: ['open accessibility settings', 'অ্যাক্সেসিবিলিটি সেটিংস খোলো'], value: 'accessibility' },
    { keys: ['open notification settings', 'নোটিফিকেশন সেটিংস খোলো'], value: 'notifications' },
    { keys: ['open default app settings', 'ডিফল্ট অ্যাপ সেটিংস খোলো'], value: 'default_apps' },
    { keys: ['open maya app settings', 'অ্যাপের সেটিংস খোলো'], value: 'app' }
  ];
  const settingsCommand = settingsCommands.find(item => item.keys.includes(command));
  if (settingsCommand) return { type: 'open_settings', value: settingsCommand.value };

  const englishAlarm = command.match(/^(?:set )?alarm (?:for|at) (\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  const bengaliAlarm = command.match(/^(সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত)?\s*(\d{1,2})(?::(\d{2}))?\s*(?:টায়|টায়)?\s*(?:অ্যালার্ম|এলার্ম)\s*(?:দাও|দিয়ে দাও|সেট করো)?$/);
  if (englishAlarm) {
    const time = formatClockTime(englishAlarm[1], englishAlarm[2], englishAlarm[3]);
    if (time) return { type: 'set_alarm', value: time, message: 'MAYA alarm' };
  }
  if (bengaliAlarm) {
    const time = formatClockTime(bengaliAlarm[2], bengaliAlarm[3], bengaliAlarm[1]);
    if (time) return { type: 'set_alarm', value: time, message: 'MAYA alarm' };
  }
  const englishTimer = command.match(/^(?:set )?timer(?: for)? (\d{1,5})\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)$/);
  const bengaliTimer = command.match(/^(\d{1,5})\s*(সেকেন্ড|সেকেন্ডের|মিনিট|মিনিটের|ঘণ্টা|ঘন্টার|ঘন্টা)\s*(?:এর )?(?:টাইমার|timer)\s*(?:দাও|চালু করো|সেট করো)?$/);
  const timerMatch = englishTimer || bengaliTimer;
  if (timerMatch) {
    const amount = Number(timerMatch[1]);
    const unit = timerMatch[2];
    const multiplier = /^(?:seconds?|secs?|সেকেন্ড|সেকেন্ডের)$/.test(unit) ? 1 : /^(?:minutes?|mins?|মিনিট|মিনিটের)$/.test(unit) ? 60 : 3600;
    const seconds = amount * multiplier;
    if (Number.isInteger(seconds) && seconds >= 1 && seconds <= 86400) return { type: 'set_timer', value: String(seconds), message: 'MAYA timer' };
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
