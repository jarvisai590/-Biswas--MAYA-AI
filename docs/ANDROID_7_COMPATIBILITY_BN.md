# MAYA AI — Android 7+ সামঞ্জস্য পরিকল্পনা

## ন্যূনতম সংস্করণ

- সর্বনিম্ন Android: **Android 7.0 (API 24)**।
- বর্তমান ভিত্তি: Expo SDK 54, React Native 0.81.4।
- Expo SDK 54-এর অফিসিয়াল Android minimum support Android 7+। তাই SDK downgrade করা হবে না।
- এই ঘোষণাটি build configuration ও device testing দিয়ে যাচাই করতে হবে; শুধু SDK সমর্থন মানেই প্রতিটি MAYA feature সব ডিভাইসে পরীক্ষিত—এমন নয়।

## Android 7–9-এ আচরণ

- মূল অ্যাপ, chat UI, API-ভিত্তিক AI chat, memory sync, ছবি নির্বাচন/ক্যামেরা, voice input এবং user-confirmed dialer/SMS composer—প্রতিটি আলাদাভাবে build ও device test করতে হবে।
- Android-এর runtime permission flow ব্যবহার করতে হবে; অনুমতি না থাকলে feature বন্ধ থাকবে এবং ব্যবহারকারীকে পরিষ্কার ব্যাখ্যা দেখাবে।
- Screen sharing / Live Screen Awareness বর্তমান প্রকল্পের নথি অনুযায়ী Android 10+ feature হিসেবে ধরা হবে। Android 7–9-এ এটি disabled থাকবে; বিকল্প হিসেবে user-selected screenshot বা camera image analysis ব্যবহার করা যাবে।
- Android 13+ notification runtime permission কেবল API 33+ এ চাইতে হবে। Android 7–12-এ অপ্রাসঙ্গিক permission prompt দেখানো যাবে না।
- Wake phrase/background listening-কে সব Android সংস্করণে সবসময় চালু আছে বলে দেখানো যাবে না। Android battery policy, microphone restrictions এবং user consent মানতে হবে।

## নিরাপত্তা ও ব্যবহারকারীর নিয়ন্ত্রণ

- কল, SMS, alarm, app launch বা অন্য কোনো device action-এর আগে ব্যবহারকারীকে পরিষ্কারভাবে দেখাতে হবে কী কাজ হবে; যেখানে প্রযোজ্য সেখানে Android-এর নিজস্ব confirmation UI-তে কাজ শেষ করবে।
- Accessibility service চালু করা সম্পূর্ণ ঐচ্ছিক। এটি screen text বা private app content পড়বে না; কেবল allowlisted navigation action করবে।
- Screen capture হলে Android system consent dialog ও দৃশ্যমান foreground notification আবশ্যক। গোপন screen recording নয়।
- API-নির্ভর কোনো feature অনুপস্থিত হলে app crash না করে graceful fallback দেখাবে।

## যাচাইয়ের শর্ত

1. CI-তে Expo Android prebuild ও release resource/Kotlin compile সফল হতে হবে।
2. Generated APK-র minSdkVersion 24 হতে হবে।
3. Android 7/API 24 emulator বা বাস্তব ডিভাইসে install, launch, login/guest, chat, permission denial/grant, voice input এবং image flow পরীক্ষা করতে হবে।
4. Android 10+ ডিভাইসে screen capture এবং Android 13+ ডিভাইসে notification permission আলাদাভাবে পরীক্ষা করতে হবে।
5. CI build সফল হওয়া আর বাস্তব ফোনে পরীক্ষা সফল হওয়া—দুটি আলাদা ফল হিসেবে রিপোর্ট করতে হবে।

**বর্তমান অবস্থা:** Android 7+ হলো নির্ধারিত compatibility target। এই নথি যোগ করা হয়েছে; এখনো Android 7 ডিভাইসে নতুন APK install/run test সম্পন্ন হয়েছে বলে দাবি করা হচ্ছে না।