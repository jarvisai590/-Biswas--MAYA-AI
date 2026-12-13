const API_URL = (process.env.EXPO_PUBLIC_MAYA_API_URL || 'https://mayaai10.vercel.app').replace(/\/$/, '');
export async function planTask(task, context = {}) {
  const response = await fetch(API_URL + '/api/agent', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, context })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Agent plan তৈরি করা যায়নি');
  return data;
}

export async function runSubAgents(task) {
  const response = await fetch(API_URL + '/api/subagents', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Sub-agent analysis তৈরি করা যায়নি');
  return data;
}
