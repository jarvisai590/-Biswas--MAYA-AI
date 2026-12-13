const TABLES = new Set(['memories', 'notes', 'conversations', 'messages']);
const send = (res, status, body) => res.status(status).json(body);

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return send(res, 405, { error: 'Method not allowed' });
  }
  const base = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) return send(res, 503, { error: 'Cloud sync is not configured.' });
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return send(res, 401, { error: 'Sign in is required.' });

  try {
    const verified = await fetch(base + '/auth/v1/user', { headers: { apikey: key, Authorization: 'Bearer ' + token } });
    if (!verified.ok) return send(res, 401, { error: 'Your session is invalid or expired.' });
    const user = await verified.json();
    const table = String(req.query?.table || '');
    if (!TABLES.has(table)) return send(res, 400, { error: 'Unsupported data table.' });
    const url = base + '/rest/v1/' + table;
    const headers = { apikey: key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'return=representation' };
    const id = String(req.query?.id || '');

    if (req.method === 'GET') {
      const q = new URLSearchParams({ select: '*', user_id: 'eq.' + user.id, order: table === 'messages' ? 'created_at.asc' : 'updated_at.desc' });
      if (req.query?.conversation_id) q.set('conversation_id', 'eq.' + String(req.query.conversation_id));
      if (id) q.set('id', 'eq.' + id);
      const response = await fetch(url + '?' + q.toString(), { headers });
      const data = await response.json();
      if (!response.ok) return send(res, response.status, { error: data?.message || 'Could not load data.' });
      return send(res, 200, { data });
    }
    if (req.method === 'POST') {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const fields = { memories: ['title','content','category'], notes: ['title','content','color'], conversations: ['title'], messages: ['conversation_id','role','content'] }[table];
      const record = { user_id: user.id };
      for (const f of fields) if (body[f] !== undefined) record[f] = body[f];
      if (table === 'messages') {
        if (!['user','model'].includes(record.role)) return send(res, 400, { error: 'Invalid message role.' });
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(record.conversation_id || ''))) {
          return send(res, 400, { error: 'A valid conversation id is required.' });
        }
        const conversationQuery = new URLSearchParams({
          select: 'id',
          id: 'eq.' + record.conversation_id,
          user_id: 'eq.' + user.id
        });
        const conversationResponse = await fetch(base + '/rest/v1/conversations?' + conversationQuery.toString(), { headers });
        const ownedConversations = await conversationResponse.json();
        if (!conversationResponse.ok) return send(res, 502, { error: 'Could not verify the conversation owner.' });
        if (!Array.isArray(ownedConversations) || ownedConversations.length !== 1) {
          return send(res, 400, { error: 'The conversation does not belong to this account.' });
        }
      }
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(record) });
      const data = await response.json();
      if (!response.ok) return send(res, response.status, { error: data?.message || 'Could not save data.' });
      return send(res, 201, { data });
    }
    if (!id) return send(res, 400, { error: 'A record id is required.' });
    const filter = '?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(user.id);
    if (req.method === 'DELETE') {
      const response = await fetch(url + filter, { method: 'DELETE', headers });
      if (!response.ok) return send(res, response.status, { error: 'Could not delete data.' });
      return send(res, 200, { success: true });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const fields = { memories: ['title','content','category'], notes: ['title','content','color'], conversations: ['title'], messages: ['content'] }[table];
    const record = {};
    for (const f of fields) if (body[f] !== undefined) record[f] = body[f];
    if (table !== 'messages') record.updated_at = new Date().toISOString();
    const response = await fetch(url + filter, { method: 'PATCH', headers, body: JSON.stringify(record) });
    const data = await response.json();
    if (!response.ok) return send(res, response.status, { error: data?.message || 'Could not update data.' });
    return send(res, 200, { data });
  } catch (error) {
    return send(res, 502, { error: 'Cloud data service is temporarily unavailable.' });
  }
};
