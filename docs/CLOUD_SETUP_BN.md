# MAYA Cloud Account & Memory Setup

এই পরিবর্তনে shared cloud data-এর নিরাপদ backend foundation যোগ হয়েছে। Android ও Website একই Supabase project ব্যবহার করতে পারবে। **UI-তে Login/Signup এবং sync চালু না হওয়া পর্যন্ত এটিকে সম্পূর্ণ feature বলা যাবে না।**

## 1. Supabase project
1. https://supabase.com/ এ একটি project তৈরি করুন।
2. Project Settings → API থেকে Project URL এবং anon/public key নিন।
3. Supabase → SQL Editor-এ `supabase/schema.sql`-এর সম্পূর্ণ SQL চালান।
4. Authentication → Providers-এ Email provider চালু রাখুন।

## 2. Vercel environment variables
Vercel project → Settings → Environment Variables-এ যোগ করুন:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- আগে থেকে থাকা `GEMINI_API_KEY`

Production, Preview এবং Development-এ সেট করে redeploy করুন।

## 3. Android Expo public variables
লোকাল build-এর জন্য `.env`-এ যোগ করুন:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_MAYA_API_URL`

Anon key frontend-এ ব্যবহারযোগ্য public key; **service-role key কখনোই অ্যাপ, ওয়েবসাইট বা GitHub-এ দেবেন না।**

## 4. API
Signed-in user's access token দিয়ে `/api/data?table=memories`, `notes`, `conversations`, অথবা `messages` ব্যবহার করা যাবে। API token যাচাই করে এবং database Row Level Security প্রতিটি user-এর data আলাদা রাখে।

## বর্তমান অবস্থা
এই commit database schema এবং authenticated data API যোগ করে। Login/Signup UI, token lifecycle, app/web sync wiring, notes UI, final Android build এবং live deployment validation এখনো আলাদা implementation ও test ধাপ। এগুলো সম্পন্ন না হওয়া পর্যন্ত MAYA-কে production-ready বলা হবে না।
