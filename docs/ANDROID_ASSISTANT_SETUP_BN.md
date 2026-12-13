# MAYA Android Assistant Setup

## এই branch-এ যা যোগ হয়েছে
- Android `VoiceInteractionService` এবং `VoiceInteractionSessionService` native Kotlin component।
- MAYA-র MainActivity-তে `ACTION_ASSIST` entry point।
- Chat screen-এ বাংলা speech-to-text microphone control। প্রথমবার ব্যবহার করলে Android microphone permission চাইবে।
- Android speech recognizer-এর ভাষা হিসেবে `bn-BD` ব্যবহার করা হয়েছে; ফোনে বাংলা speech pack/service উপলভ্য থাকতে হবে।

## Default Assistant হিসেবে চালু করা
1. নতুন APK ইনস্টল করো।
2. Android Settings → Apps → Default apps → Digital assistant app খোলো (TECNO/HiOS-এ নাম বা অবস্থান ভিন্ন হতে পারে)।
3. MAYA নির্বাচন করো।
4. ফোনের assistant gesture/button চেপে পরীক্ষা করো। এই gesture MAYA খুলবে।

## Voice input কীভাবে কাজ করে
- MAYA Chat screen-এ microphone বোতাম চাপলে speech recognition শুরু হবে।
- প্রথমবার microphone permission চাইবে।
- স্বীকৃত বাংলা লেখা chat box-এ বসবে; তুমি চাইলে পাঠাবে।
- এটি এখন push-to-talk/foreground voice input; অ্যাপ বন্ধ বা screen off অবস্থায় “হ্যালো মায়া” wake-word listening চালু নয়।

## গুরুত্বপূর্ণ Android সীমাবদ্ধতা
- Default Assistant integration এবং hotword detection আলাদা ফিচার। Wake word সারাক্ষণ শোনার জন্য আলাদা on-device hotword engine, user-started foreground microphone service, battery/notification handling এবং OEM-specific testing দরকার। Android background microphone restrictions এড়িয়ে গোপনে শোনা হবে না।
- Live screen understanding-এর জন্য Android MediaProjection consent flow ও visible foreground notification দরকার; এখনো live capture নেই। বর্তমানে user-selected screenshot/photo analysis আছে।
- কল, SMS পাঠানো, কেনাকাটা, ফাইল মোছা ও সংবেদনশীল কাজের আগে আলাদা নিশ্চিতকরণ থাকবে।
- Chat-এ দেওয়া অনুমতি Android system permission-এর বিকল্প নয়। প্রয়োজনীয় permission ফোনে আলাদাভাবে দিতে হবে।

## Device verification
1. Android assistant selector-এ MAYA দেখা যায় কি না পরীক্ষা করো।
2. MAYA নির্বাচন করে assistant gesture চালাও।
3. Chat screen-এর microphone বোতামে বাংলা বলে transcript পরীক্ষা করো।
4. Camera, Gallery, dialer, SMS composer এবং app links বাস্তব ফোনে পরীক্ষা করো।
5. TECNO/HiOS battery optimization থেকে MAYA-কে background restriction-এ না রাখার বিষয়টি বিবেচনা করো; তবে wake word feature এখনো সক্রিয় নয়।
