// MAYA multi-perspective sub-agent analysis. These agents reason independently; they do not browse or execute actions.
const MODEL = 'gemini-3.8-flash';
const ROLES = [
  { id: 'planner', name: 'পরিকল্পনা সহকারী', prompt: 'Break the user task into a practical, ordered plan. Identify prerequisites and a realistic first step.' },
  { id: 'analyst', name: 'বিশ্লেষণ সহকারী', prompt: 'Analyze the task, identify useful information, dependencies, and likely obstacles. Do not claim external research.' },
  { id: 'safety', name: 'নিরাপত্তা পর্যালোচক', prompt: 'Review the plan for privacy, security, consent, and irreversible actions. Suggest safer alternatives.' }
];

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const suppliedKey = (req.headers || {})['x-maya-gemini-key'];
  const key = typeof suppliedKey === 'string' && suppliedKey.length >= 20 && suppliedKey.length <= 256 ? suppliedKey : process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI service is not configured.' });
  const task = String(req.body?.task || '').trim();
  if (!task || task.length > 4000) return res.status(400).json({ error: 'একটি কাজ লিখুন (সর্বোচ্চ ৪০০০ অক্ষর)।' });
  try {
    const results = await Promise.all(ROLES.map(async (role) => {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'তুমি MAYA-র একজন বিশেষজ্ঞ সহকারী। বাংলায় সংক্ষিপ্ত, বাস্তবসম্মত উত্তর দাও। ' + role.prompt + ' কোনো কাজ সম্পন্ন হয়েছে বলে দাবি করবে না।' }] },
          contents: [{ role: 'user', parts: [{ text: task }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 700 }
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || 'Sub-agent analysis failed.');
      const text = data?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
      if (!text) throw new Error('Sub-agent returned an empty result.');
      return { id: role.id, name: role.name, result: text };
    }));
    return res.status(200).json({ results, mode: 'parallel_reasoning_only', note: 'এগুলো সমান্তরাল বিশ্লেষণ; ওয়েব ব্রাউজিং বা ফোনে কাজ সম্পাদন করে না।' });
  } catch (error) {
    return res.status(502).json({ error: 'Sub-agent service could not complete the analysis. Please try again.' });
  }
};
