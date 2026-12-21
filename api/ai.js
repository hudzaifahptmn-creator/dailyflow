
import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''

  if (!token) {
    return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' })
  }

  const { SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY } = process.env

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !GEMINI_API_KEY) {
    return res.status(500).json({
      error: 'Konfigurasi server belum lengkap. Periksa environment variables Vercel.'
    })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }
  })

  const { data: { user }, error } = await supabase.auth.getUser(token)

  if (error || !user) {
    return res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk kembali.' })
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : ''

  if (!prompt || prompt.length > 4000) {
    return res.status(400).json({ error: 'Isi pertanyaan 1–4000 karakter.' })
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Kamu adalah DAILYFLOW AI Coach, asisten produktivitas yang ramah dan praktis. Jawab dalam Bahasa Indonesia, ringkas, terstruktur, dan realistis. Jangan mengarang data pengguna.\n\nPertanyaan pengguna: ${prompt}`
            }]
          }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 900 }
        })
      }
    )

    const payload = await response.json()

    if (!response.ok) {
      return res.status(502).json({
        error: payload.error?.message || 'Layanan AI sedang tidak tersedia.'
      })
    }

    const answer = payload.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || 'Maaf, AI belum memberikan jawaban.'

    return res.status(200).json({ answer })
  } catch {
    return res.status(502).json({
      error: 'Tidak dapat menghubungi layanan AI saat ini.'
    })
  }
}
