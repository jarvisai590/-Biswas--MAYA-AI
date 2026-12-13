import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const cloudReady = Boolean(url && anonKey && !url.includes('YOUR_PROJECT'));
export const supabase = cloudReady ? createClient(url, anonKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
}) : null;

export async function signUp(email, password, displayName) {
  if (!supabase) throw new Error('Supabase সেটআপ করা হয়নি।');
  return supabase.auth.signUp({ email, password, options: { data: { display_name: displayName || 'MAYA User' } } });
}
export async function signIn(email, password) {
  if (!supabase) throw new Error('Supabase সেটআপ করা হয়নি।');
  return supabase.auth.signInWithPassword({ email, password });
}
export async function signOut() {
  if (!supabase) return;
  return supabase.auth.signOut();
}
export async function cloudRequest(method, table, body, id) {
  if (!supabase) throw new Error('Cloud sync configured নয়।');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('আগে লগইন করো।');
  const query = new URLSearchParams({ table });
  if (id) query.set('id', id);
  const response = await fetch((process.env.EXPO_PUBLIC_MAYA_API_URL || 'https://mayaai10.vercel.app') + '/api/data?' + query, {
    method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Cloud request failed');
  return result.data ?? result;
}
export async function syncChat(messages) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return false;
  const { data: rows } = await supabase.from('conversations').select('id').order('updated_at',{ascending:false}).limit(1);
  let conversationId = rows?.[0]?.id;
  if (!conversationId) {
    const { data, error } = await supabase.from('conversations').insert({ user_id: session.user.id, title: 'MAYA chat' }).select('id').single();
    if (error) throw error;
    conversationId = data.id;
  }
  const last = messages.slice(-2);
  const records = last.map(m => ({ user_id: session.user.id, conversation_id: conversationId, role: m.from === 'maya' ? 'model' : 'user', content: m.text }));
  if (records.length) {
    const { error } = await supabase.from('messages').insert(records);
    if (error) throw error;
  }
  return true;
}

export async function loadCloudChat() {
  if (!supabase) return [];
  const { data: conversations, error: conversationError } = await supabase.from('conversations').select('id').order('updated_at',{ascending:false}).limit(1);
  if (conversationError) throw conversationError;
  const id = conversations?.[0]?.id;
  if (!id) return [];
  const { data, error } = await supabase.from('messages').select('role,content,created_at').eq('conversation_id',id).order('created_at',{ascending:true}).limit(100);
  if (error) throw error;
  return (data || []).map(row => ({ from: row.role === 'user' ? 'you' : 'maya', text: row.content }));
}
