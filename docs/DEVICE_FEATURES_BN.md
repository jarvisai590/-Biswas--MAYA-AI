# MAYA — ফোন, ক্যামেরা ও Agent action

## ১. ক্যামেরা ও ছবি/স্ক্রিনশট বিশ্লেষণ
- Android camera permission নিয়ে ছবি তোলা যায়।
- Gallery permission নিয়ে আগের ছবি বা screenshot বেছে নেওয়া যায়।
- ছবি base64 হিসেবে `/api/vision`-এ যায়; Gemini বাংলায় বর্ণনা/স্ক্রিনশট ব্যাখ্যা দেয়।
- পাঠানোর আগে ব্যবহারকারী নিজে ছবি নির্বাচন করে। অ্যাপ গোপনে ছবি তোলে না।

## ২. ফোনের কাজ
- Dial action কেবল Android dialer-এ নম্বর বসায়; কল শুরু করে না।
- SMS action SMS composer-এ নম্বর ও বার্তা বসায়; Send ব্যবহারকারীকে চাপতে হয়।
- YouTube, WhatsApp, Maps, Chrome, Facebook ও Gmail-এর HTTPS app links খোলা যায়। অ্যাপ ইনস্টল না থাকলে browser খুলতে পারে।
- প্রতিটি কাজের আগে MAYA confirmation dialog দেখায়।

## ৩. Agent execution
- Gemini Agent plan-এর প্রতিটি step-এ typed action থাকে।
- Server-side validation কেবল dial, sms, allowlisted open_app এবং HTTPS open_url অনুমোদন করে।
- Android app confirmation ছাড়া action execute করে না।
- Unknown/unsupported action বাতিল হয়; model-generated arbitrary URI চালানো হয় না।

## ৪. Screen understanding-এর সীমা
- User-selected screenshot analysis আছে।
- Live Screen Sharing native MediaProjection service দিয়ে যুক্ত: ব্যবহারকারীর system consent, foreground notification, on-device frame capture এবং explicit Analyze চাপার পর Gemini Vision upload। এটি গোপন capture নয়; ব্যবহারকারী Stop Sharing বা notification action দিয়ে বন্ধ করতে পারেন।
- Accessibility service দিয়ে গোপনে অন্য অ্যাপের content পড়া হয় না।

## ৫. Build ও পরীক্ষা
- `npm install`
- `npx expo prebuild --platform android`
- `npx expo run:android` অথবা GitHub Actions APK workflow।
- Camera, Gallery, dialer, SMS composer এবং app links বাস্তব Android ডিভাইসে পরীক্ষা করতে হবে।
