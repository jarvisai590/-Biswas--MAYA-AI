import { Linking, NativeModules } from 'react-native';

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
  if (action.type === 'open_url') return 'তোমার অনুমতি নিয়ে HTTPS ওয়েব ঠিকানাটি ব্রাউজারে খুলবে।';
  if (action.type === 'search_web') return 'তোমার অনুমতি নিয়ে এই প্রশ্নটি Google-এ খুঁজবে; ফলাফল তুমি নিজে পর্যালোচনা করবে।';
  if (action.type === 'open_settings') return 'Android-এর নির্বাচিত Settings পেজ খুলবে; কোনো permission নিজে থেকে চালু হবে না।';
  if (action.type === 'set_alarm') return 'Clock app-এ alarm-এর সময় বসিয়ে review করার screen খুলবে; তোমাকে নিজে Save করতে হবে।';
  if (action.type === 'set_timer') return 'Clock app-এ timer বসিয়ে review করার screen খুলবে; তোমাকে নিজে Start করতে হবে।';
  if (action.type === 'accessibility_global_action') return 'MAYA Android-এর অনুমোদিত navigation action চালাবে। Accessibility permission Android Settings-এ আলাদাভাবে চালু থাকতে হবে; screen content পড়া হবে না।';
  return 'এই ধাপটি সমর্থিত নয়।';
}

export async function executeDeviceAction(action) {
  if (!action || typeof action !== 'object') throw new Error('কাজের ধরন পাওয়া যায়নি।');
  let url = '';
  if (action.type === 'dial' || action.type === 'sms') {
    const number = String(action.value || '').replace(/[\s().-]/g, '');
    if (!/^\+?[0-9]{5,18}$/.test(number)) throw new Error('সঠিক ফোন নম্বর পাওয়া যায়নি।');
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
  if (action.type === 'accessibility_global_action') {
    const allowed = ['back', 'home', 'recents', 'notifications', 'quick_settings'];
    const value = String(action.value || '').toLowerCase();
    if (!allowed.includes(value)) throw new Error('এই Android navigation action অনুমোদিত নয়।');
    const nativeModule = NativeModules.MayaScreenCapture;
    if (!nativeModule?.performGlobalAction) throw new Error('Accessibility navigation-এর জন্য নতুন APK build প্রয়োজন।');
    await nativeModule.performGlobalAction(value);
    return { performed: true, action: value };
  }
  if (action.type === 'open_settings') {
    const setting = String(action.value || '').toLowerCase().trim();
    if (!['general', 'accessibility', 'notifications', 'default_apps', 'app'].includes(setting)) throw new Error('এই Android Settings destination অনুমোদিত নয়।');
    const nativeModule = NativeModules.MayaScreenCapture;
    if (!nativeModule?.openSystemSetting) throw new Error('Android native settings module-এর জন্য নতুন APK build প্রয়োজন।');
    await nativeModule.openSystemSetting(setting);
    return { opened: true, setting };
  }
  if (action.type === 'set_alarm') {
    const match = String(action.value || '').match(/^([01]?[0-9]|2[0-3]):([0-5][0-9])$/);
    if (!match) throw new Error('Alarm-এর সময় HH:MM 24-hour format-এ দিতে হবে।');
    const nativeModule = NativeModules.MayaScreenCapture;
    if (!nativeModule?.setAlarm) throw new Error('Android Clock integration-এর জন্য নতুন APK build প্রয়োজন।');
    await nativeModule.setAlarm(Number(match[1]), Number(match[2]), String(action.message || 'MAYA alarm').slice(0, 80));
    return { opened: true, action: 'set_alarm', time: action.value };
  }
  if (action.type === 'set_timer') {
    const seconds = Number(action.value);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400) throw new Error('Timer ১ সেকেন্ড থেকে ২৪ ঘণ্টার মধ্যে হতে হবে।');
    const nativeModule = NativeModules.MayaScreenCapture;
    if (!nativeModule?.setTimer) throw new Error('Android Clock integration-এর জন্য নতুন APK build প্রয়োজন।');
    await nativeModule.setTimer(seconds, String(action.message || 'MAYA timer').slice(0, 80));
    return { opened: true, action: 'set_timer', seconds };
  }
  if (action.type === 'search_web') {
    const query = String(action.value || '').trim();
    if (!query || query.length > 180 || /[\u0000-\u001f]/.test(query)) throw new Error('Search query সঠিক নয়।');
    const searchUrl = 'https://www.google.com/search?q=' + encodeURIComponent(query);
    await Linking.openURL(searchUrl);
    return { opened: true, url: searchUrl, action: 'search_web' };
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
