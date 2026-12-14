import { Linking } from 'react-native';

const APP_LINKS = {
  youtube: { app: 'vnd.youtube://', web: 'https://www.youtube.com/' },
  whatsapp: { app: 'whatsapp://', web: 'https://wa.me/' },
  instagram: { app: 'instagram://app', web: 'https://www.instagram.com/' },
  telegram: { app: 'tg://resolve?domain=telegram', web: 'https://t.me/' },
  maps: { app: 'geo:0,0?q=', web: 'https://www.google.com/maps' },
  chrome: { app: 'googlechrome://', web: 'https://www.google.com/' },
  facebook: { app: 'fb://feed', web: 'https://www.facebook.com/' },
  gmail: { app: 'googlegmail://', web: 'https://mail.google.com/' }
};

export function describeDeviceAction(action) {
  if (!action || typeof action !== 'object') return 'এই ধাপটি সরাসরি ফোনে চালানো যাবে না।';
  if (action.type === 'dial') return 'ফোনের ডায়ালারে নম্বরটি খুলবে। কল নিজে থেকে করা হবে না; Dialer থেকে তোমাকেই কল শুরু করতে হবে।';
  if (action.type === 'sms') return 'SMS অ্যাপে নম্বর ও বার্তা বসবে। পাঠানোর আগে তুমি নিজে দেখে Send চাপবে।';
  if (action.type === 'open_app') return 'তালিকাভুক্ত অ্যাপটি ফোনে ইনস্টল থাকলে সেটি খোলার চেষ্টা করবে; না থাকলে তার ওয়েবসাইট খুলবে।';
  if (action.type === 'open_url') return 'অনুমোদিত HTTPS ওয়েব ঠিকানাটি ব্রাউজারে খুলবে।';
  return 'এই ধাপটি সমর্থিত নয়।';
}

export async function executeDeviceAction(action) {
  if (!action || typeof action !== 'object') throw new Error('কাজের ধরন পাওয়া যায়নি।');
  let url = '';
  if (action.type === 'dial' || action.type === 'sms') {
    const number = String(action.value || '').replace(/[\\s().-]/g, '');
    if (!/^\\+?[0-9]{5,18}$/.test(number)) throw new Error('সঠিক ফোন নম্বর পাওয়া যায়নি।');
    if (action.type === 'dial') {
      url = 'tel:' + number;
    } else {
      const body = String(action.message || '').slice(0, 500);
      url = 'sms:' + number + (body ? '?body=' + encodeURIComponent(body) : '');
    }
    await Linking.openURL(url);
    return { opened: true, url, action: action.type };
  }
  if (action.type === 'open_app') {
    const name = String(action.value || '').toLowerCase().trim();
    if (!Object.prototype.hasOwnProperty.call(APP_LINKS, name)) throw new Error('এই অ্যাপটি নিরাপদ তালিকায় নেই।');
    const target = APP_LINKS[name];
    try {
      await Linking.openURL(target.app);
      return { opened: true, url: target.app, app: name, fallback: false };
    } catch (error) {
      await Linking.openURL(target.web);
      return { opened: true, url: target.web, app: name, fallback: true };
    }
  }
  if (action.type === 'open_url') {
    const candidate = String(action.value || '');
    let parsed;
    try { parsed = new URL(candidate); } catch { throw new Error('ওয়েব ঠিকানাটি সঠিক নয়।'); }
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) throw new Error('শুধু নিরাপদ HTTPS লিংক খোলা যাবে।');
    url = parsed.toString();
    await Linking.openURL(url);
    return { opened: true, url, action: 'open_url' };
  }
  throw new Error('এই Agent action ফোনে চালানোর জন্য অনুমোদিত নয়।');
}
