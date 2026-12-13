// ElevenLabs text-to-speech proxy. Keep ELEVENLABS_API_KEY on the server only.
const VOICE_ID = 'bAflOx3qWJ0dSskWpOUH';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'ElevenLabs is not configured. Add ELEVENLABS_API_KEY to Vercel Environment Variables.' });
  }
  const text = String(req.body?.text || '').trim();
  if (!text || text.length > 3000) {
    return res.status(400).json({ error: 'Text must contain between 1 and 3000 characters.' });
  }
  try {
    const response = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + VOICE_ID + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.48, similarity_boost: 0.82, style: 0.25, use_speaker_boost: true }
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      return res.status(response.status).json({ error: detail.slice(0, 500) || 'ElevenLabs request failed.' });
    }
    const audio = Buffer.from(await response.arrayBuffer()).toString('base64');
    return res.status(200).json({ audio, contentType: 'audio/mpeg', voiceId: VOICE_ID });
  } catch (error) {
    return res.status(502).json({ error: 'Could not reach ElevenLabs. Please try again.' });
  }
};
