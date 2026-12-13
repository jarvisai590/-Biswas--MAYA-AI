# MAYA Agent Mode — প্রথম ধাপ

## এই পরিবর্তনে কী যোগ হয়েছে
- `POST /api/agent` একটি ব্যবহারকারীর নির্দেশকে সর্বোচ্চ ৮টি ছোট ধাপে ভাগ করে।
- প্রতিটি ধাপে শিরোনাম, বর্ণনা, ধরন এবং confirmation প্রয়োজন কি না থাকে।
- ফোন বা ওয়েবের কোনো action-কে স্বয়ংক্রিয়ভাবে অনুমোদিত ধরা হয় না।
- অস্পষ্ট নির্দেশে একটিমাত্র clarification question ফেরত দেয়।
- Response-এ `execution: "not_started"` থাকে। অর্থাৎ এটি পরিকল্পনা তৈরি করে, কোনো কাজ সম্পন্ন হয়েছে বলে দাবি করে না।

## API ব্যবহার
```bash
curl -X POST https://YOUR_DOMAIN/api/agent \
  -H "Content-Type: application/json" \
  -d '{"task":"আগামীকাল সকাল ৮টায় আমাকে ডাকবে এবং মাকে একটি মেসেজ পাঠানোর কথা মনে করিয়ে দেবে"}'
```

## নিরাপত্তা সীমা
এই endpoint এখনো Android ফোনে অ্যাপ খোলা, কল করা, মেসেজ পাঠানো, স্ক্রিন পড়া বা সেটিংস বদলাতে পারে না। এসবের জন্য আলাদা Android capability, runtime permission, action confirmation UI এবং বাস্তব ডিভাইসে পরীক্ষা প্রয়োজন। এই planner শুধু review করার মতো plan দেয়।

## পরবর্তী বাস্তবায়ন
1. Android-এ Agent screen ও plan preview।
2. ব্যবহারকারীর অনুমতির পর শুধু সমর্থিত local action execute করার bridge।
3. প্রতিটি action-এর আগে confirmation এবং পরে success/failure যাচাই।
4. Login ও cloud memory-এর সঙ্গে পরিকল্পনার history যুক্ত করা।
5. Android ও website-এ একই task-plan experience।

## পরীক্ষা
- খালি task দিলে HTTP 400।
- GET দিলে HTTP 405।
- GEMINI_API_KEY না থাকলে HTTP 503।
- বৈধ task দিলে JSON plan এবং `execution: "not_started"`।
