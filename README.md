# DAILYFLOW

Aplikasi manajemen aktivitas harian berbasis React + Vite + Supabase + Vercel.

## Fitur yang sudah disiapkan
- Registrasi dan login email/password melalui Supabase Auth
- Data tugas, kebiasaan, target, dan catatan tersimpan di PostgreSQL Supabase
- Row Level Security agar pengguna hanya dapat mengakses datanya sendiri
- Sinkronisasi realtime untuk perubahan data
- AI Daily Coach melalui Vercel serverless function; Gemini API key hanya berada di server

## Setup
1. Buat project Supabase.
2. Buka SQL Editor, jalankan seluruh isi `supabase/schema.sql`.
3. Siapkan environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (isi dengan Supabase Publishable Key)
   - `SUPABASE_URL` (URL project yang sama)
   - `SUPABASE_ANON_KEY` (Publishable Key yang sama)
   - `GEMINI_API_KEY` (server-only, jangan gunakan awalan VITE_)
4. Deploy repository ini ke Vercel.
5. Setelah menambahkan/mengubah environment variables, lakukan Redeploy.

## Lokal
`npm install` lalu `npm run dev`.

Jangan pernah memasukkan Supabase secret/service_role key atau Gemini API key ke variabel yang diawali `VITE_`.
