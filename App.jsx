import { useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from './supabase'

const today = () => new Date().toISOString().slice(0, 10)
const friendlyDate = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState('login')
  const [tab, setTab] = useState('tasks')
  const [tasks, setTasks] = useState([])
  const [habits, setHabits] = useState([])
  const [notes, setNotes] = useState([])
  const [goals, setGoals] = useState([])
  const [loading, setLoading] = useState(false)
  const [newTask, setNewTask] = useState('')
  const [newHabit, setNewHabit] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newGoal, setNewGoal] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiAnswer, setAiAnswer] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthLoading(false) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  async function loadData() {
    if (!session?.user) return
    setLoading(true); setError('')
    const uid = session.user.id
    const results = await Promise.all([
      supabase.from('tasks').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('notes').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('goals').select('*').eq('user_id', uid).order('created_at', { ascending: false })
    ])
    const failure = results.find(r => r.error)
    if (failure) setError(failure.error.message)
    setTasks(results[0].data || []); setHabits(results[1].data || [])
    setNotes(results[2].data || []); setGoals(results[3].data || [])
    setLoading(false)
  }

  useEffect(() => { if (session) loadData() }, [session?.user?.id])

  useEffect(() => {
    if (!session?.user) return
    const channel = supabase.channel(`dailyflow-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${session.user.id}` }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'habits', filter: `user_id=eq.${session.user.id}` }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes', filter: `user_id=eq.${session.user.id}` }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goals', filter: `user_id=eq.${session.user.id}` }, loadData)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [session?.user?.id])

  async function authenticate(e) {
    e.preventDefault(); setError(''); setLoading(true)
    const action = authMode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password })
    if (action.error) setError(action.error.message)
    else if (authMode === 'signup' && !action.data.session) setError('Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu masuk.')
    setLoading(false)
  }

  async function addItem(table, value, setter, current, extra = {}) {
    if (!value.trim()) return
    const { data, error: err } = await supabase.from(table).insert({ user_id: session.user.id, ...extra, title: value.trim() }).select().single()
    if (err) setError(err.message); else setter([data, ...current])
  }

  async function toggleTask(task) {
    const { error: err } = await supabase.from('tasks').update({ completed: !task.completed }).eq('id', task.id)
    if (err) setError(err.message); else setTasks(items => items.map(t => t.id === task.id ? { ...t, completed: !t.completed } : t))
  }
  async function removeItem(table, id, setter) {
    const { error: err } = await supabase.from(table).delete().eq('id', id)
    if (err) setError(err.message); else setter(items => items.filter(x => x.id !== id))
  }
  async function toggleHabit(habit) {
    const next = !habit.done_today
    const { error: err } = await supabase.from('habits').update({ done_today: next, last_done: next ? today() : null }).eq('id', habit.id)
    if (err) setError(err.message); else setHabits(items => items.map(h => h.id === habit.id ? { ...h, done_today: next, last_done: next ? today() : null } : h))
  }
  async function askAI(e) {
    e.preventDefault(); if (!aiPrompt.trim()) return
    setAiLoading(true); setAiAnswer(''); setError('')
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ prompt: aiPrompt.trim() })
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'AI belum bisa dihubungi.')
      setAiAnswer(payload.answer)
    } catch (err) { setError(err.message) }
    finally { setAiLoading(false) }
  }

  const completed = tasks.filter(t => t.completed).length
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0
  const tabs = [{ id: 'tasks', label: 'Tugas', icon: '✓' }, { id: 'habits', label: 'Kebiasaan', icon: '↗' }, { id: 'goals', label: 'Target', icon: '◎' }, { id: 'notes', label: 'Catatan', icon: '▤' }, { id: 'ai', label: 'AI Coach', icon: '✦' }]

  if (!isSupabaseConfigured) return <SetupScreen />
  if (authLoading) return <div className="center-screen"><div className="spinner" />Memuat DAILYFLOW...</div>
  if (!session) return <main className="auth-shell"><div className="brand"><span className="brand-mark">D</span><span>DAILYFLOW</span></div><section className="auth-card"><div className="eyebrow">SMART DAILY ACTIVITY MANAGEMENT</div><h1>{authMode === 'login' ? 'Selamat datang kembali.' : 'Mulai atur harimu.'}</h1><p className="muted">Satu ruang untuk fokus, berkembang, dan menyelesaikan hal penting.</p><form onSubmit={authenticate} className="stack"><label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@email.com" /></label><label>Password<input type="password" required minLength="6" value={password} onChange={e => setPassword(e.target.value)} placeholder="Minimal 6 karakter" /></label><button className="primary" disabled={loading}>{loading ? 'Memproses...' : authMode === 'login' ? 'Masuk ke DAILYFLOW' : 'Buat akun'}</button></form><p className="switch-auth">{authMode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'} <button className="text-button" onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>{authMode === 'login' ? 'Daftar' : 'Masuk'}</button></p>{error && <p className="error">{error}</p>}</section><p className="footer-note">Rencanakan dengan sadar. Jalani dengan fokus.</p></main>

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">D</span><span>DAILYFLOW</span></div><div className="side-label">WORKSPACE</div><nav>{tabs.map(t => <button key={t.id} className={`nav-item ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}><span>{t.icon}</span>{t.label}</button>)}</nav><div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{session.user.email?.[0]?.toUpperCase()}</div><div className="user-email">{session.user.email}</div></div><button className="nav-item signout" onClick={() => supabase.auth.signOut()}>↪ Keluar</button></div></aside>
  <main className="main"><header className="topbar"><div><div className="eyebrow">RUANG KENDALI HARIAN</div><h1>Hari ini, lebih terarah.</h1><p className="muted">{friendlyDate}</p></div><button className="ghost" onClick={loadData}>↻ Segarkan</button></header>
  <section className="stats"><article className="stat-card"><span className="stat-icon">☑</span><div className="stat-label">Tugas selesai</div><strong>{completed}<small> / {tasks.length}</small></strong><div className="progress"><i style={{ width: `${progress}%` }} /></div></article><article className="stat-card"><span className="stat-icon">◷</span><div className="stat-label">Kebiasaan hari ini</div><strong>{habits.filter(h => h.done_today).length}<small> / {habits.length}</small></strong><div className="progress"><i style={{ width: `${habits.length ? habits.filter(h => h.done_today).length / habits.length * 100 : 0}%` }} /></div></article><article className="stat-card"><span className="stat-icon">◎</span><div className="stat-label">Target aktif</div><strong>{goals.length}</strong><div className="stat-caption">Terus bergerak maju</div></article></section>
  {error && <div className="notice error">{error}<button onClick={() => setError('')}>×</button></div>}
  <section className="content-card"><div className="section-heading"><div><div className="eyebrow">MY WORKSPACE</div><h2>{tabs.find(t => t.id === tab)?.label}</h2></div>{loading && <span className="muted">Memuat...</span>}</div>
  {tab === 'tasks' && <><form className="add-row" onSubmit={e => { e.preventDefault(); addItem('tasks', newTask, setTasks, tasks); setNewTask('') }}><input value={newTask} onChange={e => setNewTask(e.target.value)} placeholder="Apa yang ingin kamu selesaikan?" /><button className="primary">+ Tambah tugas</button></form><div className="item-list">{tasks.length ? tasks.map(t => <div className="item" key={t.id}><button className={`check ${t.completed ? 'checked' : ''}`} onClick={() => toggleTask(t)}>{t.completed ? '✓' : ''}</button><span className={t.completed ? 'done' : ''}>{t.title}</span><button className="delete" onClick={() => removeItem('tasks', t.id, setTasks)}>×</button></div>) : <Empty title="Belum ada tugas" text="Tambahkan satu hal penting untuk memulai." />}</div></>}
  {tab === 'habits' && <><form className="add-row" onSubmit={e => { e.preventDefault(); addItem('habits', newHabit, setHabits, habits, { done_today: false }); setNewHabit('') }}><input value={newHabit} onChange={e => setNewHabit(e.target.value)} placeholder="Contoh: Membaca 10 halaman" /><button className="primary">+ Tambah kebiasaan</button></form><div className="item-list">{habits.length ? habits.map(h => <div className="item" key={h.id}><button className={`check ${h.done_today ? 'checked' : ''}`} onClick={() => toggleHabit(h)}>{h.done_today ? '✓' : ''}</button><span className={h.done_today ? 'done' : ''}>{h.title}</span><button className="delete" onClick={() => removeItem('habits', h.id, setHabits)}>×</button></div>) : <Empty title="Bangun kebiasaan baik" text="Mulai dari kebiasaan kecil yang konsisten." />}</div></>}
  {tab === 'goals' && <><form className="add-row" onSubmit={e => { e.preventDefault(); addItem('goals', newGoal, setGoals, goals); setNewGoal('') }}><input value={newGoal} onChange={e => setNewGoal(e.target.value)} placeholder="Target yang ingin dicapai..." /><button className="primary">+ Tambah target</button></form><div className="item-list">{goals.length ? goals.map(g => <div className="item" key={g.id}><span className="goal-dot">◎</span><span>{g.title}</span><button className="delete" onClick={() => removeItem('goals', g.id, setGoals)}>×</button></div>) : <Empty title="Tentukan arahmu" text="Tuliskan target yang ingin kamu capai." />}</div></>}
  {tab === 'notes' && <><form className="add-row" onSubmit={e => { e.preventDefault(); addItem('notes', newNote, setNotes, notes); setNewNote('') }}><input value={newNote} onChange={e => setNewNote(e.target.value)} placeholder="Catatan, ide, atau pengingat..." /><button className="primary">+ Simpan catatan</button></form><div className="item-list">{notes.length ? notes.map(n => <div className="item" key={n.id}><span className="note-icon">▤</span><span>{n.title}</span><button className="delete" onClick={() => removeItem('notes', n.id, setNotes)}>×</button></div>) : <Empty title="Simpan ide di sini" text="Catatanmu tersimpan di cloud dan tersinkron." />}</div></>}
  {tab === 'ai' && <div className="ai-panel"><div className="ai-orb">✦</div><h3>AI Daily Coach</h3><p className="muted">Minta bantuan menyusun prioritas, memecah target, atau membuat rencana harian.</p><form onSubmit={askAI} className="ai-form"><textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} placeholder="Contoh: Bantu susun jadwal produktif untuk hari ini..." rows="4" /><button className="primary" disabled={aiLoading}>{aiLoading ? 'AI sedang berpikir...' : '✦ Tanya AI Coach'}</button></form>{aiAnswer && <div className="ai-answer">{aiAnswer}</div>}</div>}
  </section><footer>DAILYFLOW <span>•</span> Rencanakan dengan sadar, jalani dengan fokus.</footer></main></div>
}

function Empty({ title, text }) { return <div className="empty"><div className="empty-icon">✧</div><strong>{title}</strong><p>{text}</p></div> }
function SetupScreen() { return <main className="auth-shell"><div className="brand"><span className="brand-mark">D</span><span>DAILYFLOW</span></div><section className="auth-card"><div className="eyebrow">SATU LANGKAH LAGI</div><h1>Hubungkan database-mu.</h1><p className="muted">Tambahkan Project URL dan Publishable Key Supabase sebagai environment variables di Vercel dengan nama:</p><pre>VITE_SUPABASE_URL{'\n'}VITE_SUPABASE_ANON_KEY</pre><p className="muted">Setelah itu lakukan redeploy. Jangan masukkan secret key atau service_role key.</p></section></main> }
