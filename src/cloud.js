import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const cloudReady = Boolean(url && anonKey && !url.includes('YOUR_PROJECT'));
export const supabase = cloudReady ? createClient(url, anonKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
}) : null;

function requireClient() {
  if (!supabase) throw new Error('Supabase URL ও anon key সেট করা হয়নি।');
  return supabase;
}
async function currentUserId() {
  const client = requireClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session?.user?.id) throw new Error('আগে MAYA account-এ লগইন করো।');
  return data.session.user.id;
}

export async function signUp(email, password, displayName) {
  const client = requireClient();
  return client.auth.signUp({ email, password, options: { data: { display_name: displayName || 'MAYA User' } } });
}
export async function signIn(email, password) {
  return requireClient().auth.signInWithPassword({ email, password });
}
export async function signOut() {
  if (!supabase) return;
  return supabase.auth.signOut();
}

export async function loadCloudChat() {
  const client = requireClient();
  const userId = await currentUserId();
  const { data: conversations, error: conversationError } = await client.from('conversations')
    .select('id').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1);
  if (conversationError) throw conversationError;
  const id = conversations?.[0]?.id;
  if (!id) return [];
  const { data, error } = await client.from('messages').select('role,content,created_at')
    .eq('conversation_id', id).eq('user_id', userId).order('created_at', { ascending: true }).limit(100);
  if (error) throw error;
  return (data || []).map(row => ({ from: row.role === 'user' ? 'you' : 'maya', text: row.content }));
}

export async function syncChat(messages) {
  const client = requireClient();
  const userId = await currentUserId();
  const { data: rows, error: listError } = await client.from('conversations').select('id')
    .eq('user_id', userId).order('updated_at', { ascending: false }).limit(1);
  if (listError) throw listError;
  let conversationId = rows?.[0]?.id;
  if (!conversationId) {
    const { data, error } = await client.from('conversations')
      .insert({ user_id: userId, title: 'MAYA chat' }).select('id').single();
    if (error) throw error;
    conversationId = data.id;
  }
  const records = messages.slice(-2).map(m => ({
    user_id: userId, conversation_id: conversationId,
    role: m.from === 'maya' ? 'model' : 'user', content: String(m.text || '').slice(0, 8000)
  }));
  if (records.length) {
    const { error } = await client.from('messages').insert(records);
    if (error) throw error;
  }
  return true;
}

export async function loadCloudNotes() {
  const client = requireClient();
  const userId = await currentUserId();
  const { data, error } = await client.from('notes').select('id,title,content,color,created_at')
    .eq('user_id', userId).order('updated_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data || []).map(row => ({ id: row.id, title: row.title, content: row.content, color: row.color, createdAt: row.created_at }));
}
export async function createCloudNote(note) {
  const client = requireClient();
  const userId = await currentUserId();
  const { data, error } = await client.from('notes').insert({
    user_id: userId, title: String(note.title || 'নতুন নোট').slice(0, 160),
    content: String(note.content || '').slice(0, 10000), color: 'mint'
  }).select('id,title,content,color,created_at').single();
  if (error) throw error;
  return { id: data.id, title: data.title, content: data.content, color: data.color, createdAt: data.created_at };
}
export async function deleteCloudNote(id) {
  const client = requireClient();
  const userId = await currentUserId();
  const { error } = await client.from('notes').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function loadCloudMemories() {
  const client = requireClient();
  const userId = await currentUserId();
  const { data, error } = await client.from('memories').select('id,title,content,category,created_at')
    .eq('user_id', userId).order('updated_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data || []).map(row => ({ id: row.id, text: row.content, title: row.title, category: row.category, createdAt: row.created_at }));
}
export async function createCloudMemory(text) {
  const client = requireClient();
  const userId = await currentUserId();
  const content = String(text || '').trim().slice(0, 2000);
  if (!content) throw new Error('স্মৃতির লেখা খালি রাখা যাবে না।');
  const { data, error } = await client.from('memories').insert({
    user_id: userId, title: content.slice(0, 100), content, category: 'user'
  }).select('id,title,content,category,created_at').single();
  if (error) throw error;
  return { id: data.id, text: data.content, title: data.title, category: data.category, createdAt: data.created_at };
}
export async function deleteCloudMemory(id) {
  const client = requireClient();
  const userId = await currentUserId();
  const { error } = await client.from('memories').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function loadCompanionSettings() {
  const client = requireClient();
  const userId = await currentUserId();
  const { data, error } = await client.from('companion_settings').select('character,skills')
    .eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data || null;
}
export async function saveCompanionSettings(character, skills) {
  const client = requireClient();
  const userId = await currentUserId();
  const { error } = await client.from('companion_settings').upsert({
    user_id: userId, character, skills, updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' });
  if (error) throw error;
  return true;
}

export async function clearCloudChat() {
  const client = requireClient();
  const userId = await currentUserId();
  const { error } = await client.from('conversations').delete().eq('user_id', userId);
  if (error) throw error;
}
