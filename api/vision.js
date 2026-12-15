// Image understanding endpoint. Keep Gemini credentials on the server only.
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({error:'Method not allowed'}); }
  const suppliedKey = (req.headers || {})['x-maya-gemini-key'];
  const key = typeof suppliedKey === 'string' && suppliedKey.length >= 20 && suppliedKey.length <= 256 ? suppliedKey : process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({error:'AI service is not configured.'});
  const { image, mimeType = 'image/jpeg', prompt = 'Describe this image in detail.' } = req.body || {};
  if (typeof image !== 'string' || image.length > 7000000 || !/^image\/(jpeg|png|webp)$/i.test(mimeType)) return res.status(400).json({error:'Valid JPEG, PNG or WEBP image data is required.'});
  const base64 = image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/,'');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return res.status(400).json({error:'Invalid image encoding.'});
  try {
    const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key='+encodeURIComponent(key), {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({contents:[{role:'user',parts:[{text:String(prompt).slice(0,1200)},{inline_data:{mime_type:mimeType,data:base64}}]}],generationConfig:{maxOutputTokens:1200}})
    });
    const data=await upstream.json();
    if(!upstream.ok) return res.status(upstream.status).json({error:data?.error?.message||'Image analysis failed.'});
    const answer=data?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();
    if(!answer) return res.status(502).json({error:'No image analysis returned.'});
    return res.status(200).json({answer});
  } catch(e) { return res.status(502).json({error:'Could not reach image analysis service.'}); }
};
