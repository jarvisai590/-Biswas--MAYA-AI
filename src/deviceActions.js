import { Linking } from 'react-native';

const APP_LINKS = {
  youtube: 'https://www.youtube.com/',
  whatsapp: 'https://wa.me/',
  maps: 'https://www.google.com/maps',
  chrome: 'https://www.google.com/',
  facebook: 'https://www.facebook.com/',
  gmail: 'https://mail.google.com/'
};

export function describeDeviceAction(action) {
  if (!action || typeof action !== 'object') return 'এই ধাপটি সরাসরি ফোনে চালানো যাবে না।';
  if (action.type === 'dial') return 'ফোনের ডায়ালারে নম্বরটি খুলবে। কল নিজে থেকে করা হবে না।';
  if (action.type === 'sms') return 'SMS অ্যাপে নম্বর ও বার্তা বসবে। পাঠানোর আগে তুমি নিজে দেখে Send চাপবে।';
  if (action.type === 'open_app') return 'তালিকাভুক্ত অ্যাপ/সার্ভিসটি খোলার চেষ্টা করবে।';
  if (action.type === 'open_url') return 'অনুমোদিত HTTPS ওয়েব ঠিকানাটি ব্রাউজারে খুলবে।';
  return 'এই ধাপটি সমর্থিত নয়।';
}

export async function executeDeviceAction(action) {
  if (!action || typeof action !== 'object') throw new Error('কাজের ধরন পাওয়া যায়নি।');
  let url = '';
  if (action.type === 'dial') {
    const number = String(action.value || '').replace(/[\\s().-]/g, '');
    if (!/^\\+?[0-9]{5,18}$/.test(number)) throw new Error('সঠিক ফোন নম্বর পাওয়া যায়নি।');
    url = 'tel:' + number;
  } else if (action.type === 'sms') {
    const number = String(action.value || '').replace(/[\\s().-]/g, '');
    if (!/^\\+?[0-9]{5,18}$/.test(number)) throw new Error('সঠিক SMS নম্বর পাওয়া যায়নি।');
    const body = String(action.message || '').slice(0, 500);
    url = 'sms:' + number + (body ? '?body=' + encodeURIComponent(body) : '');
  } else if (action.type === 'open_app') {
    const name = String(action.value || '').toLowerCase().trim();
    if (!Object.prototype.hasOwnProperty.call(APP_LINKS, name)) throw new Error('এই অ্যাপটি নিরাপদ তালিকায় নেই।');
    url = APP_LINKS[name];
  } else if (action.type === 'open_url') {
    const candidate = String(action.value || '');
    let parsed;
    try { parsed = new URL(candidate); } catch { throw new Error('ওয়েব ঠিকানাটি সঠিক নয়।'); }
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) throw new Error('শুধু নিরাপদ HTTPS লিংক খোলা যাবে।');
    url = parsed.toString();
  } else {
    throw new Error('এই Agent action ফোনে চালানোর জন্য অনুমোদিত নয়।');
  }
  await Linking.openURL(url);
  return { opened: true, url };
}
