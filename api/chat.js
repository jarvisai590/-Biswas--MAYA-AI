// Vercel serverless endpoint. Keep GEMINI_API_KEY in Vercel Environment Variables.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI service is not configured. Add GEMINI_API_KEY to the server environment.' });
  const { messages = [] } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
    return res.status(400).json({ error: 'Send between 1 and 30 chat messages.' });
  }
  const contents = messages.map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text || '').slice(0, 8000) }]
  }));
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are Maya, a helpful, warm, respectful personal AI assistant. Reply in the language used by the user, especially natural Bengali. Be honest about capabilities and never claim to control a device unless a connected tool actually performed the action.' }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1200 }
      })
    });
    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || 'Gemini request failed.' });
    }
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!text) return res.status(502).json({ error: 'Gemini returned an empty response.' });
    return res.status(200).json({ reply: text });
  } catch (error) {
    return res.status(502).json({ error: 'Could not reach Gemini. Please try again.' });
  }
}
