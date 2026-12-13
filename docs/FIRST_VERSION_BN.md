# MAYA AI — প্রথম সংস্করণের কাজের নথি

## এই রিপোজিটরিতে থাকা ভিত্তি
- Expo SDK 54 Android অ্যাপ ও responsive website
- Gemini chat API; API key server-side
- Supabase schema ও authenticated data API
- Agent Mode task planner: পরিকল্পনা করে, নিজে থেকে ফোনে action চালায় না
- Vision API: JPEG/PNG/WEBP image Gemini-তে পাঠিয়ে ব্যাখ্যা
- Android local chat/notes/reminder

## Cloud setup আবশ্যক
1. Supabase project তৈরি করে SQL Editor-এ `supabase/schema.sql` চালান।
2. Vercel-এ `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` দিন।
3. Expo build environment-এ `EXPO_PUBLIC_MAYA_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` দিন।
4. redeploy করে Android-এ physical device test করুন।

## নিরাপত্তা ও বাস্তব সীমা
- Agent endpoint কেবল plan দেয়; প্রতিটি device/web action-এর আগে user confirmation ও Android native implementation দরকার।
- Android অন্য অ্যাপ খোলা/কল/SMS-এ system intent ব্যবহার করা যায়; নীরবে কল/SMS পাঠানো বা অন্য অ্যাপের private data পড়া যায় না।
- Screen capture, accessibility service, background microphone এবং continuous voice-এর জন্য আলাদা Android permissions, native code, user-visible consent ও device testing দরকার।
- Vision API-তে ছবি পাঠানোর আগে UI-তে user consent ও image size validation রাখতে হবে।
- Supabase schema-র RLS চালু না করে public data API ব্যবহার করবেন না।

## আজকের release checklist
- [ ] Supabase SQL apply
- [ ] Vercel environment variables verify
- [ ] Website login/signup + sync UI
- [ ] Android login/signup UI + session restore
- [ ] Android APK build + install + real-device test
- [ ] Agent confirmation UI + safe allowlisted Android intents
- [ ] Vision picker/camera UI + consent
- [ ] Live API smoke tests
- [ ] Verify Vercel production deployment

এই checklist সম্পন্ন না হওয়া পর্যন্ত অ্যাপটিকে production-ready বা সব ফিচার চালু বলা যাবে না।
