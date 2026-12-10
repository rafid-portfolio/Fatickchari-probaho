# দৈনিক ফটিকছড়ি প্রবাহ — অ্যাডমিন PWA ও পোর্টাল

বাংলা সংবাদ পোর্টাল **দৈনিক ফটিকছড়ি প্রবাহ**-এর জন্য মোবাইল-ফার্স্ট ইনস্টলেবল PWA অ্যাডমিন অ্যাপ এবং ওয়েবসাইট।

---

## ১. সুপাবেজ (Supabase) সেটআপ

1. Supabase ড্যাশবোর্ডে একটি নতুন প্রজেক্ট তৈরি করুন।
2. **SQL Editor**-এ গিয়ে [`supabase/schema.sql`](./supabase/schema.sql) ফাইলটি সম্পূর্ণ কপি করে রান করুন। এতে `articles`, `ads`, `settings` টেবিল, `media` স্টোরেজ বাকেট এবং কঠোর RLS (Row Level Security) পলিসি তৈরি হবে।
3. **গুরুত্বপূর্ণ নিরাপত্তা নির্দেশনা:**
   - Supabase ড্যাশবোর্ডে **Authentication → Providers / Sign In → Email** অথবা **Authentication → Settings** এ যান।
   - **"Allow new users to sign up"** অপশনটি **অবশ্যই বন্ধ (OFF)** রাখুন, যাতে বাইরের কেউ নতুন অ্যাকাউন্ট খুলতে না পারে।
   - এরপর **Authentication → Users → Add user** থেকে কেবল সম্পাদকের একক ইমেইল ও পাসওয়ার্ড তৈরি করুন।

---

## ২. এনভায়রনমেন্ট ভ্যারিয়েবল (Environment Variables)

ক্লায়েন্ট অ্যাপে কেবল **Anon (Public) Key** ব্যবহার করা হয়। কখনোই `SUPABASE_SERVICE_ROLE_KEY` ক্লায়েন্ট কোড বা ব্রাউজারে রাখবেন না।

### লাইভ প্রিভিউ (Vite)
`.env` ফাইলে যোগ করুন:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### আলাদা Next.js অ্যাডমিন PWA (ZIP এক্সপোর্ট)
অ্যাডমিন অ্যাপের `.env.local` ফাইলে যোগ করুন:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## ৩. অ্যান্ড্রয়েড Chrome-এ অ্যাপ হিসেবে ইনস্টল (PWA)

1. HTTPS ডোমেইনে অ্যাডমিন লিংক খুলুন।
2. `beforeinstallprompt` ইভেন্ট চালু হলে উপরের লাল অ্যাপ বারের **"অ্যাপ ইনস্টল"** চিপে ট্যাপ করুন (অথবা Chrome মেনু থেকে **Add to Home screen / Install app** নির্বাচন করুন)।
3. হোম স্ক্রিন থেকে খোলার পর এটি পুরোপুরি নেটিভ মোবাইল অ্যাপের মতো `standalone` পোর্ট্রেট মোডে চলবে।
