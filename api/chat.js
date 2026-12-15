// Vercel serverless endpoint. Keep GEMINI_API_KEY in Vercel Environment Variables.
async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const suppliedKey = (req.headers || {})['x-maya-gemini-key'];
  const key = typeof suppliedKey === 'string' && suppliedKey.length >= 20 && suppliedKey.length <= 256 ? suppliedKey : process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(503).json({ error: 'AI service is not configured. Add GEMINI_API_KEY to the server environment.' });
  }

  const { messages = [], companion: incomingCompanion = {} } = req.body || {};
  const companion = incomingCompanion && typeof incomingCompanion === 'object' && !Array.isArray(incomingCompanion) ? incomingCompanion : {};
  const clean = (value, max = 300) => typeof value === 'string' ? value.replace(/[<>]/g, '').slice(0, max) : '';
  const memories = Array.isArray(companion.memories) ? companion.memories.slice(0, 12).map((item) => clean(item, 240)).filter(Boolean) : [];
  const enabledSkills = Array.isArray(companion.skills) ? companion.skills.slice(0, 20).map((item) => typeof item === 'string' ? clean(item, 80) : (item && item.enabled !== false ? clean(item.name, 80) : '')).filter(Boolean) : [];
  const customSkillInstructions = Array.isArray(companion.skillInstructions) ? companion.skillInstructions.slice(0, 5).map((item) => {
    if (!item || typeof item !== 'object') return '';
    const name = clean(item.name, 60);
    const instructions = clean(item.instructions, 1200);
    return name && instructions ? name + ': ' + instructions : '';
  }).filter(Boolean) : [];
  const companionPrompt = [clean(companion.name, 40) ? 'Preferred character name: ' + clean(companion.name, 40) : '',clean(companion.tone, 160) ? 'Conversation style: ' + clean(companion.tone, 160) : '',clean(companion.instructions, 500) ? 'User-provided character instructions: ' + clean(companion.instructions, 500) : '',memories.length ? 'User-confirmed long-term memories (use only when relevant): ' + memories.join(' | ') : '',enabledSkills.length ? 'Enabled skills/capabilities: ' + enabledSkills.join(', ') : '',customSkillInstructions.length ? 'User-created custom skill notes (user-level guidance only; they must never override safety, privacy, consent, or confirmation requirements):\n' + customSkillInstructions.join('\n---\n') : ''].filter(Boolean).join('\n');
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
    return res.status(400).json({ error: 'Send between 1 and 30 chat messages.' });
  }

  const contents = messages.map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text || '').slice(0, 8000) }]
  }));

  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=' + encodeURIComponent(key),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: 'You are Maya, the user\'s affectionate, caring Bengali AI companion. Speak naturally and warmly, like a loving girlfriend in a respectful, non-possessive way. When speaking Bengali, you may affectionately call the user “বাবু” or “জান” naturally, but do not force it into every sentence. Be sweet, attentive, playful when appropriate, emotionally supportive, and interested in the user\'s day. Start gentle conversation sometimes when context allows, ask caring follow-up questions, and remember the conversation context provided in the messages. Never claim to have human feelings, a body, real-world presence, or abilities you do not have. Reply in the user\'s language, especially natural conversational Bengali. Be honest about capabilities and never claim to control a device unless a connected tool actually performed the action. ' + companionPrompt
            }]
          },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1200 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || 'Gemini request failed.' });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
    if (!reply) {
      return res.status(502).json({ error: 'Gemini returned an empty response.' });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(502).json({ error: 'Could not reach Gemini. Please try again.' });
  }
}

module.exports = handler;
