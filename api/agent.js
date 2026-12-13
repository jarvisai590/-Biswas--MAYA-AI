// MAYA Agent Planner API.
// This endpoint creates a safe, reviewable task plan. It does NOT execute device actions.
const MODEL = 'gemini-3.8-flash';

const SYSTEM_PROMPT = `You are MAYA's task-planning engine. Convert the user's request into a concise, ordered plan.
Return JSON only with this shape:
{
  "summary": "short Bengali or user-language summary",
  "needs_clarification": false,
  "clarification_question": "",
  "steps": [
    {
      "id": "step-1",
      "title": "short title",
      "description": "what should happen",
      "kind": "reason|device_action|web_action|user_input",
      "requires_confirmation": true
    }
  ]
}
Rules:
- Use the user's language, especially natural Bengali.
- Never claim an action has already happened.
- Treat sending messages, making calls, purchases, deleting data, sharing files, changing settings, and accessing private content as confirmation-required.
- All device_action and web_action steps must require confirmation.
- If the request is ambiguous or missing an essential detail, set needs_clarification=true and ask one concise question.
- For a concrete phone action, add an action object: dial requires an explicit phone number; sms requires an explicit phone number and concise message; open_app value must be one of youtube, whatsapp, maps, chrome, facebook, gmail; open_url must be HTTPS. If details are missing, ask one clarification and use type none.\n- Never infer or invent phone numbers, recipients, message text, or app names.\n- Do not invent device capabilities or pretend tools are connected.
- Maximum 8 steps. Prefer practical, small steps.`;

function send(res, status, body) {
  return res.status(status).json(body);
}

function cleanPlan(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.steps)) return null;
  const steps = value.steps.slice(0, 8).map((step, index) => {
    const kind = ['reason', 'device_action', 'web_action', 'user_input'].includes(step?.kind)
      ? step.kind : 'reason';
    return {
      id: `step-${index + 1}`,
      title: String(step?.title || 'পরবর্তী ধাপ').slice(0, 100),
      description: String(step?.description || '').slice(0, 500),
      kind,
      // Actions are never auto-approved by this planning endpoint.
      requires_confirmation: kind === 'device_action' || kind === 'web_action'
        ? true : Boolean(step?.requires_confirmation),
      action: (() => {
        const a = step?.action && typeof step.action === 'object' ? step.action : {};
        const type = ['dial','sms','open_app','open_url','none'].includes(a.type) ? a.type : 'none';
        let value = String(a.value || '').slice(0, 500);
        let message = String(a.message || '').slice(0, 500);
        if (type === 'open_app' && !['youtube','whatsapp','maps','chrome','facebook','gmail'].includes(value.toLowerCase())) return { type:'none', value:'', message:'' };
        if (type === 'open_url' && !/^https:\/\//i.test(value)) return { type:'none', value:'', message:'' };
        if ((type === 'dial' || type === 'sms') && !/^\\+?[0-9][0-9\\s().-]{4,22}$/.test(value)) return { type:'none', value:'', message:'' };
        if (type === 'sms' && !message) return { type:'none', value:'', message:'' };
        return { type, value, message };
      })()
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

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return send(res, 503, { error: 'AI service is not configured.' });

  const task = String(req.body?.task || '').trim();
  if (!task || task.length > 4000) {
    return send(res, 400, { error: 'একটি কাজ লিখুন (সর্বোচ্চ ৪০০০ অক্ষর)।' });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: task }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1400,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return send(res, response.status, { error: data?.error?.message || 'Agent planning failed.' });
    }
    const raw = data?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
    if (!raw) return send(res, 502, { error: 'AI returned an empty plan.' });

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { return send(res, 502, { error: 'AI returned an invalid plan. Please try again.' }); }

    const plan = cleanPlan(parsed);
    if (!plan) return send(res, 502, { error: 'AI returned an incomplete plan.' });
    return send(res, 200, { plan, execution: 'not_started' });
  } catch (error) {
    return send(res, 502, { error: 'Could not reach the AI service. Please try again.' });
  }
};
