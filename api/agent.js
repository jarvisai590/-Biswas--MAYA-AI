// MAYA Agent: safe planning plus explicitly confirmed, allowlisted Android intents.
const MODEL = 'gemini-3.8-flash';
const SYSTEM_PROMPT = [
  'You are MAYA task planner. Return JSON only.',
  'Shape: {"summary":"...","needs_clarification":false,"clarification_question":"","steps":[{"id":"step-1","title":"...","description":"...","kind":"reason|device_action|web_action|user_input","requires_confirmation":true,"action":{"type":"dial|sms|open_app|open_url|search_web|open_settings|set_alarm|set_timer|none","value":"","message":""}}]}',
  'Use the user language, especially natural Bengali. Maximum 8 steps.',
  'Never claim an action already happened. All device_action and web_action steps require confirmation.',
  'Supported device actions only: dial needs an explicit phone number; sms needs an explicit phone number and explicit message; open_app value must be one of youtube, whatsapp, instagram, telegram, maps, chrome, facebook, gmail; open_url must be HTTPS; open_settings value must be one of general, accessibility, notifications, default_apps, app; set_alarm value must be a 24-hour HH:MM time; set_timer value must be a whole number of seconds from 1 to 86400. Alarm and timer actions only open the Android Clock review screen; the user must confirm Save or Start there. For browser tasks use kind web_action and action type search_web for a search query or open_url for an explicit HTTPS URL. You may create several sequential web_action steps. For filling forms or clicking buttons, give clear user_input instructions only; do not claim to click, submit, log in, purchase, upload, or change account settings.',
  'Never invent phone numbers, recipients, message text or app names. If essential details are missing, ask one clarification and set action type none.',
  'Do not propose hidden monitoring, background recording, reading private app data, direct calls, automatic SMS sending, purchases or deleting files.',
  'For reason and user_input steps set action type none. web_action may only use a validated HTTPS URL or a search_web query. Do not pretend to click, fill or submit forms.'
].join('\n');

function send(res, status, body) {
  return res.status(status).json(body);
}

function cleanPlan(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.steps)) return null;
  const steps = value.steps.slice(0, 8).map((step, index) => {
    const kind = ['reason', 'device_action', 'web_action', 'user_input'].includes(step?.kind) ? step.kind : 'reason';
    const a = step?.action && typeof step.action === 'object' ? step.action : {};
    let type = ['dial', 'sms', 'open_app', 'open_url', 'search_web', 'open_settings', 'set_alarm', 'set_timer', 'none'].includes(a.type) ? a.type : 'none';
    let valueText = String(a.value || '').slice(0, 500);
    const message = String(a.message || '').slice(0, 500);
    if (type === 'open_app' && !['youtube', 'whatsapp', 'instagram', 'telegram', 'maps', 'chrome', 'facebook', 'gmail'].includes(valueText.toLowerCase())) type = 'none';
    if (type === 'open_url') {
      try {
        const parsed = new URL(valueText);
        const host = parsed.hostname.toLowerCase();
        const privateHost = host === 'localhost' || host.endsWith('.local') ||
          host === '::1' || host.startsWith('fc') || host.startsWith('fd') ||
          /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
          /^169\.254\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host);
        if (parsed.protocol !== 'https:' || !host || parsed.username || parsed.password || privateHost) type = 'none';
        else valueText = parsed.toString();
      } catch { type = 'none'; }
    }
    if (type === 'search_web' && (!valueText.trim() || valueText.length > 180 || /[\u0000-\u001f]/.test(valueText))) type = 'none';
    if (type === 'open_settings' && !['general', 'accessibility', 'notifications', 'default_apps', 'app'].includes(valueText.toLowerCase())) type = 'none';
    if (type === 'set_alarm' && !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(valueText)) type = 'none';
    if (type === 'set_timer' && (!/^\d{1,5}$/.test(valueText) || Number(valueText) < 1 || Number(valueText) > 86400)) type = 'none';
    if ((type === 'dial' || type === 'sms') && !/^\+?[0-9][0-9\s().-]{4,22}$/.test(valueText)) type = 'none';
    if (type === 'sms' && !message) type = 'none';
    if (kind !== 'device_action' && kind !== 'web_action') type = 'none';
    if (kind === 'web_action' && !['open_url', 'search_web'].includes(type)) type = 'none';
    if (type === 'none') valueText = '';
    return {
      id: 'step-' + (index + 1),
      title: String(step?.title || 'পরবর্তী ধাপ').slice(0, 100),
      description: String(step?.description || '').slice(0, 500),
      kind,
      requires_confirmation: kind === 'device_action' || kind === 'web_action' ? true : Boolean(step?.requires_confirmation),
      action: { type, value: valueText, message: ['sms', 'set_alarm', 'set_timer'].includes(type) ? message : '' }
    };
  });
  return {
    summary: String(value.summary || 'কাজের পরিকল্পনা তৈরি হয়েছে।').slice(0, 500),
    needs_clarification: Boolean(value.needs_clarification),
    clarification_question: String(value.clarification_question || '').slice(0, 500),
    steps
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed' });
  }
  const suppliedKey = (req.headers || {})['x-maya-gemini-key'];
  const apiKey = typeof suppliedKey === 'string' && suppliedKey.length >= 20 && suppliedKey.length <= 256 ? suppliedKey : process.env.GEMINI_API_KEY;
  if (!apiKey) return send(res, 503, { error: 'AI service is not configured.' });
  const task = String(req.body?.task || '').trim();
  if (!task || task.length > 4000) return send(res, 400, { error: 'একটি কাজ লিখুন (সর্বোচ্চ ৪০০০ অক্ষর)।' });
  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent?key=' + encodeURIComponent(apiKey),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: task }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1600, responseMimeType: 'application/json' }
        })
      }
    );
    const data = await response.json();
    if (!response.ok) return send(res, response.status, { error: data?.error?.message || 'Agent planning failed.' });
    const raw = data?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
    if (!raw) return send(res, 502, { error: 'AI returned an empty plan.' });
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return send(res, 502, { error: 'AI returned an invalid plan. Please try again.' }); }
    const plan = cleanPlan(parsed);
    if (!plan) return send(res, 502, { error: 'AI returned an incomplete plan.' });
    return send(res, 200, { plan, execution: 'awaiting_user_confirmation' });
  } catch (error) {
    return send(res, 502, { error: 'Could not reach the AI service. Please try again.' });
  }
};

module.exports.cleanPlan = cleanPlan;
