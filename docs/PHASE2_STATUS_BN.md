# MAYA — দ্বিতীয় পর্যায়ের কাজের অবস্থা

এই নথি কোডে যুক্ত সক্ষমতা এবং এখনো অসম্পূর্ণ native Android কাজ আলাদা করে দেখায়। কোনো ফিচারকে বাস্তবে পরীক্ষা করা হয়েছে বলে দাবি করা হচ্ছে না।

## এই পরিবর্তনে যুক্ত

- Intro screen এখন নিজে থেকে Home-এ চলে যায় না; ব্যবহারকারী Login / নতুন অ্যাকাউন্ট অথবা Guest mode বেছে নিতে পারে।
- সফল Login-এর পরে Home screen খোলে।
- Settings থেকে ElevenLabs কণ্ঠের test playback চালানো যায়।
- Visual Hub-এ ছবি বা স্ক্রিনশট বিশ্লেষণের আগে নিজের প্রশ্ন লিখে পাঠানো যায়।
- Agent পরিকল্পনার প্রতিটি সমর্থিত ধাপের সম্পন্ন অবস্থা দেখায়; প্রতিটি ফোন বা ব্রাউজার action-এর আগে আলাদা confirmation লাগে।
- Agent নিরাপদ HTTPS URL browser-এ খুলতে পারে।
- WhatsApp ও Instagram-এর পাশাপাশি Telegram-এর app/web link shortcut যোগ হয়েছে।
- তিনটি parallel sub-agent role যোগ হয়েছে: Planner, Analyst এবং Safety Reviewer। তারা একই task নিয়ে আলাদা বিশ্লেষণ দেয়।
- APK workflow এখন manual dispatch-এ সীমিত; push হলেই APK build শুরু হবে না।

## সীমা ও পরবর্তী native Android কাজ

- **Wake Phrase (partial):** Settings থেকে ব্যবহারকারী চাইলে MAYA app foreground-এ থাকা অবস্থায় “Hey Maya” / “Hello Maya” / “হ্যালো মায়া” শোনার একটি opt-in speech-recognition session চালু করতে পারে। phrase শনাক্ত হলে একবারের command capture হয় এবং listener বন্ধ হয়। এটি Android system hotword detector নয়; screen lock, background, reboot বা সবসময় শোনার নিশ্চয়তা দেয় না। পূর্ণ always-on wake word এখনো অসম্পূর্ণ।
- **Live Screen Awareness (code implemented; device test pending):** Visual Hub থেকে Start Screen Sharing চাপলে Android MediaProjection system consent prompt দেখায়। সম্মতি দিলে foreground notification-সহ native service low-resolution frame নেয়; MAYA কেবল ব্যবহারকারী Analyze Current Screen চাপলে frame Gemini Vision-এ পাঠায়। Stop button বা notification action দিয়ে sharing বন্ধ করা যায়। Android 10/TECNO-তে permission, notification, rotation, stop এবং battery আচরণ হাতে পরীক্ষা করতে হবে।
- **WhatsApp / Instagram automation:** অ্যাপ বা তাদের public share link খোলা যায়; ব্যক্তিগত message পড়া, স্বয়ংক্রিয়ভাবে পাঠানো, account scraping বা গোপন নিয়ন্ত্রণ নেই।
- **Browser Agent:** অনুমোদিত HTTPS URL browser-এ খোলে; ওয়েবসাইটে login করে form পূরণ, click বা multi-page workflow এখনো বাস্তবায়িত নয়।
- **Sub-agents:** তিনটি independent Gemini role parallel analysis করে; তারা external web search, tools বা phone actions নিজেরা চালায় না।
- **Phone control (expanded):** dialer, SMS composer, allowlisted apps/HTTPS links, Android Settings পেজ এবং Clock-এর Alarm/Timer review screen খোলা যায়। Alarm Save, Timer Start, কল ও SMS send ব্যবহারকারী নিজে সম্পন্ন করবে; কোনো permission নিজে থেকে চালু হয় না।

## পরীক্ষার প্রয়োজন

- GitHub Actions verification এবং Android bundle export সফল হয়েছে কি না পরীক্ষা করতে হবে।
- Vercel deployment সফল না হওয়া পর্যন্ত production website/API-তে নতুন endpoint পাওয়া যাবে না।
- Supabase migration ও environment variables ঠিক আছে কি না নিশ্চিত করতে হবে।
- TECNO Android 10-এ microphone, ElevenLabs playback, camera, notifications, app links এবং Android permission flow হাতে পরীক্ষা করতে হবে।
- কোনো APK তৈরি বা device test সফল হয়েছে বলে এই নথি দাবি করে না।
