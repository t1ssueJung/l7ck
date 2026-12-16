import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, Cloud, LockKeyhole, Mail, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import { createClient, type Session } from '@supabase/supabase-js'
import App, { defaultSaved, readSaved, type Saved } from './App'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const supabase = url && publishableKey ? createClient(url, publishableKey) : null

type AuthMode = 'signin' | 'signup' | 'reset'
const redirectTo = () => window.location.origin + window.location.pathname
const readableError = (message: string) => {
  if (message.includes('Invalid login credentials')) return '이메일 또는 비밀번호를 확인해 주세요.'
  if (message.includes('Email not confirmed')) return '이메일 인증 후 로그인해 주세요.'
  if (message.includes('User already registered')) return '이미 가입된 이메일입니다. 로그인해 주세요.'
  return message
}

function CloudGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [data, setData] = useState<Saved | null>(null)
  const [loadError, setLoadError] = useState('')
  const [migration, setMigration] = useState<Saved | null>(null)
  const [syncState, setSyncState] = useState('클라우드 연결됨')
  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const savedRef = useRef('')
  const saveChain = useRef<Promise<void>>(Promise.resolve())
  const client = supabase!
  useEffect(() => {
    client.auth.getSession().then(({ data: result }) => { setSession(result.session); setChecking(false) })
    const { data: listener } = client.auth.onAuthStateChange((event, next) => { setSession(next); setChecking(false); if (event === 'PASSWORD_RECOVERY') setRecovering(true) })
    return () => listener.subscription.unsubscribe()
  }, [client])
  useEffect(() => {
    const userId = session?.user.id
    if (!userId) { setData(null); setMigration(null); return }
    let active = true
    setData(null); setLoadError(''); setMigration(null)
    client.from('classrooms').select('data').eq('user_id', userId).maybeSingle().then(({ data: row, error }) => {
      if (!active) return
      if (error) { setLoadError(`명부를 불러오지 못했어요: ${readableError(error.message)}`); return }
      if (row) {
        const saved = { ...defaultSaved, ...(row.data as Partial<Saved>) }
        savedRef.current = JSON.stringify(saved); setData(saved)
      } else {
        const legacy = readSaved()
        if (legacy.students.length || legacy.custom.trim()) setMigration(legacy)
        else { savedRef.current = ''; setData({ ...defaultSaved }) }
      }
    })
    return () => { active = false }
  }, [client, session?.user.id])
  useEffect(() => {
    const userId = session?.user.id
    if (!userId || !data) return
    const serialized = JSON.stringify(data)
    if (serialized === savedRef.current) return
    setSyncState('저장 중...')
    const timer = window.setTimeout(() => {
      saveChain.current = saveChain.current.then(async () => {
        const { error } = await client.from('classrooms').upsert({ user_id: userId, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
        if (error) { setSyncState('저장 실패'); setLoadError(`변경 내용을 저장하지 못했어요: ${readableError(error.message)}`) }
        else { savedRef.current = serialized; setSyncState('클라우드에 저장됨') }
      })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [client, session?.user.id, data])
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setMessage(''); setBusy(true)
    try {
      if (mode === 'reset') {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() })
        if (error) throw error
        setMessage('비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.')
      } else if (mode === 'signup') {
        const { data: result, error } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectTo() } })
        if (error) throw error
        if (!result.session) setMessage('가입 확인 메일을 보냈어요. 인증 후 로그인해 주세요.')
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      }
      setPassword('')
    } catch (error) { setMessage(readableError(error instanceof Error ? error.message : '다시 시도해 주세요.')) }
    finally { setBusy(false) }
  }
  const signOut = async () => {
    if (session && data && JSON.stringify(data) !== savedRef.current) {
      const { error } = await client.from('classrooms').upsert({ user_id: session.user.id, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      if (error) { setLoadError(`로그아웃 전 저장하지 못했어요: ${readableError(error.message)}`); return }
    }
    await saveChain.current
    const { error } = await client.auth.signOut()
    if (error) { setLoadError(readableError(error.message)); return }
    setData(null); setMigration(null); setMode('signin'); setMessage('')
  }
  const changePassword = async (next: string) => {
    const { error } = await client.auth.updateUser({ password: next })
    if (error) throw new Error(readableError(error.message))
  }
  const updateSaved: Dispatch<SetStateAction<Saved>> = value => setData(current => {
    if (!current) return current
    return typeof value === 'function' ? value(current) : value
  })
  if (checking) return <div className="account-loading"><RefreshCw size={27}/> 계정을 확인하고 있어요...</div>
  if (session && recovering) return <div className="migration-page"><form className="migration-card" onSubmit={async event => { event.preventDefault(); setBusy(true); const { error } = await client.auth.updateUser({ password }); setBusy(false); if (error) setMessage(readableError(error.message)); else { setRecovering(false); setPassword(''); setMessage('') } }}><ShieldCheck size={32}/><h2>새 비밀번호 설정</h2><p>앞으로 로그인할 때 사용할 비밀번호를 입력해 주세요.</p><input aria-label="새 비밀번호" type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} required placeholder="8자 이상 입력" />{message && <div className="account-message" role="status">{message}</div>}<button disabled={busy}>비밀번호 저장</button></form></div>
  if (!session) return <div className="account-page"><div className="account-art"><span>✿</span><h1>두근두근<br/>뽑기 교실</h1><p>우리 반 명부를 안전하게 보관하고<br/>어느 기기에서든 이어서 사용해요.</p><div className="account-bear">🐻 ✦ 🎈</div></div><div className="account-panel"><div className="account-card"><div className="account-icon"><Cloud size={29}/></div><span className="eyebrow">TEACHER ACCOUNT</span><h2>{mode === 'signin' ? '선생님, 반가워요!' : mode === 'signup' ? '선생님 계정 만들기' : '비밀번호 찾기'}</h2><p>{mode === 'signin' ? '로그인하면 내 반 명부가 나타나요.' : mode === 'signup' ? '선생님별로 명부와 뽑기 기록이 구분돼요.' : '가입한 이메일로 재설정 링크를 보내드려요.'}</p><form onSubmit={submit}><label><Mail size={16}/> 이메일<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="teacher@example.com" required/></label>{mode !== 'reset' && <label><LockKeyhole size={16}/> 비밀번호<input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} minLength={mode === 'signup' ? 8 : undefined} placeholder={mode === 'signup' ? '8자 이상 입력' : '비밀번호 입력'} required/></label>}{message && <div className="account-message" role="status">{message}</div>}<button className="account-submit" disabled={busy}>{busy ? '잠시만요...' : mode === 'signin' ? '로그인' : mode === 'signup' ? '계정 만들기' : '재설정 메일 보내기'} <ArrowRight size={17}/></button></form><div className="account-links">{mode === 'signin' ? <><button onClick={() => { setMode('signup'); setMessage('') }}>계정 만들기</button><button onClick={() => { setMode('reset'); setMessage('') }}>비밀번호 찾기</button></> : <button onClick={() => { setMode('signin'); setMessage('') }}>로그인으로 돌아가기</button>}</div><div className="account-security"><ShieldCheck size={17}/> 로그인한 선생님만 자기 반 명부에 접근할 수 있어요.</div></div></div></div>
  if (loadError && !data) return <div className="account-loading error"><strong>명부를 열지 못했어요</strong><p>{loadError}</p><button onClick={() => window.location.reload()}>다시 시도</button><button onClick={signOut}>로그아웃</button></div>
  if (migration) return <div className="migration-page"><div className="migration-card"><Sparkles size={32}/><h2>이 기기의 명부를 가져올까요?</h2><p>이 브라우저에 저장된 학생 {migration.students.length}명과 뽑기 기록을 현재 계정에 복사할 수 있어요.</p><button onClick={() => { savedRef.current = ''; setData(migration); setMigration(null) }}>내 계정으로 가져오기</button><button className="secondary" onClick={() => { savedRef.current = ''; setData({ ...defaultSaved }); setMigration(null) }}>새 명부로 시작하기</button></div></div>
  if (!data) return <div className="account-loading"><RefreshCw size={27}/> 내 반 명부를 불러오는 중이에요...</div>
  return <><App cloud={{ email: session.user.email || '선생님', data, setData: updateSaved, signOut, changePassword, syncState }} />{loadError && <div className="sync-error" role="alert">{loadError}<button onClick={() => setLoadError('')}>닫기</button></div>}</>
}

export default function AppRoot() { return supabase ? <CloudGate /> : <App /> }
