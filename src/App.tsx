import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, ClipboardList, Crown, Download, FileSpreadsheet, Gift, History, LockKeyhole, Menu, Plus, RotateCcw, Settings2, ShieldCheck, Shuffle, Sparkles, Star, Trash2, Trophy, UploadCloud, Users, WandSparkles, X } from 'lucide-react'
import * as XLSX from 'xlsx'
import GameStage from './GameStage'
import { playFinishSound, playShuffleSound, playStartSound } from './sounds'

type Student = { id: string; number: string; name: string; gender: string; group: number }
export type Method = 'gacha' | 'gacha2d' | 'ticket' | 'ladder' | 'garapon' | 'running' | 'teams' | 'claw' | 'race'
type Target = 'group' | 'inputNumber' | 'custom' | 'all' | 'girls' | 'boys' | 'name' | 'number'
export type Pick = { id: string; label: string; detail?: string; key: string }
export type TeamResult = { name: string; members: string[] }
export type TeamPlan = { entries: Pick[]; groups: number[]; names: string[] }
export type LadderMode = 'penalty' | 'winner' | 'order'
type Result = { label: string; detail?: string; method: Method; target: Target; mode?: LadderMode; at: string }
type Saved = { students: Student[]; groupNames: string[]; custom: string; numberStart: number; numberEnd: number; numberDrawCount: number; customDrawCount: number; studentDrawCount: number; groupDrawCount: number; counts: Record<string, number>; history: Result[]; recent: Record<string, string[]>; teams?: TeamResult[] }

const STORAGE = 'lucky-classroom-v1'
const AUTH = 'lucky-classroom-password-v1'
const METHOD: Record<Method, { name: string; sub: string; icon: string; color: string }> = {
  gacha: { name: '캡슐 뽑기', sub: '캡슐을 톡! 열어 봐요', icon: '🔮', color: 'peach' },
  gacha2d: { name: '캡슐 뽑기 2', sub: '손잡이를 쭉 당겨요', icon: '🕹️', color: 'purple' },
  garapon: { name: '추첨기', sub: '빙글빙글 손잡이를 돌려요', icon: '🟡', color: 'yellow' },
  running: { name: '달리기', sub: '친구들이 결승선으로 달려요', icon: '🏃', color: 'blue' },
  teams: { name: '팀 배정', sub: '친구들을 모둠에 나눠요', icon: '🤖', color: 'mint' },
  claw: { name: '인형 뽑기', sub: '어떤 친구를 집어 올릴까?', icon: '🧸', color: 'peach' },
  race: { name: '카레이싱', sub: '결승선을 먼저 통과해요!', icon: '🏎️', color: 'blue' },
  ticket: { name: '제비뽑기 통', sub: '제비를 섞고 쏙 뽑아요', icon: '🎟️', color: 'yellow' },
  ladder: { name: '사다리타기', sub: '선을 따라 당첨을 찾아요', icon: '🪜', color: 'purple' },
}
const METHOD_ORDER: Method[] = ['gacha', 'gacha2d', 'ticket', 'ladder', 'garapon', 'running', 'teams']
const TARGET: Record<Target, string> = { group: '모둠 선출', inputNumber: '번호 입력 선출', custom: '직접 입력 선출', all: '남·여 전체 랜덤 선출', girls: '여학생만 선출', boys: '남학생만 선출', name: '이름', number: '번호' }
const TARGET_ORDER: Target[] = ['group', 'inputNumber', 'custom', 'all', 'girls', 'boys']
const TARGET_ICON: Record<Target, string> = { group: '👥', inputNumber: '🔢', custom: '✍️', all: '🧑‍🤝‍🧑', girls: '👧', boys: '👦', name: '👤', number: '🔢' }
const LADDER_MODE: Record<LadderMode, string> = { penalty: '벌칙자 뽑기', winner: '당첨자 뽑기', order: '순서 정하기' }
const defaultSaved: Saved = { students: [], groupNames: ['햇살 모둠', '구름 모둠', '별빛 모둠', '무지개 모둠'], custom: '', numberStart: 1, numberEnd: 30, numberDrawCount: 1, customDrawCount: 1, studentDrawCount: 1, groupDrawCount: 1, counts: {}, history: [], recent: {}, teams: [] }
const readSaved = (): Saved => { try { return { ...defaultSaved, ...JSON.parse(localStorage.getItem(STORAGE) || '{}') } } catch { return defaultSaved } }
const uid = () => crypto.randomUUID()
const randomIndex = (length: number) => { const bytes = new Uint32Array(1); crypto.getRandomValues(bytes); return bytes[0] % length }
async function hashPassword(password: string, salt: string) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, material, 256)
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('')
}
async function ensurePassword() {
  const existing = localStorage.getItem(AUTH)
  if (existing) return JSON.parse(existing) as { salt: string; hash: string }
  const salt = uid()
  const hash = await hashPassword('123456!', salt)
  const value = { salt, hash }
  localStorage.setItem(AUTH, JSON.stringify(value))
  return value
}
function parseRoster(rows: unknown[][], groupCount: number): Student[] {
  const cleaned = rows.filter(row => row.some(cell => String(cell ?? '').trim()))
  if (!cleaned.length) return []
  const header = cleaned[0].map(cell => String(cell ?? '').trim().toLowerCase().replace(/\s/g, ''))
  const find = (terms: string[]) => header.findIndex(cell => terms.some(term => cell.includes(term)))
  const numberCol = find(['번호', '학번', 'number', 'no.'])
  const nameCol = find(['이름', '성명', 'name'])
  const genderCol = find(['성별', '성', 'gender', 'sex'])
  const groupCol = find(['모둠', '조', 'group'])
  if (numberCol < 0 || nameCol < 0) throw new Error('첫 번째 줄에 ‘번호’와 ‘이름’ 열이 있어야 해요.')
  const students = cleaned.slice(1).map((row, i) => ({
    id: uid(), number: String(row[numberCol] ?? '').trim(), name: String(row[nameCol] ?? '').trim(),
    gender: genderCol < 0 ? '' : String(row[genderCol] ?? '').trim(),
    group: groupCol < 0 ? i % groupCount : Math.max(0, Math.min(groupCount - 1, Number(row[groupCol]) - 1 || 0)),
  })).filter(student => student.number && student.name)
  if (!students.length) throw new Error('번호와 이름이 모두 적힌 학생을 찾지 못했어요.')
  return students
}
function App() {
  const [data, setData] = useState<Saved>(readSaved)
  const [method, setMethod] = useState<Method>('gacha')
  const [ladderMode, setLadderMode] = useState<LadderMode>('winner')
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('lucky-sound-v1') !== 'off')
  const [target, setTarget] = useState<Target>('all')
  const [section, setSection] = useState<'draw' | 'settings'>('draw')
  const [authorized, setAuthorized] = useState(sessionStorage.getItem('lucky-teacher') === 'yes')
  const [loginOpen, setLoginOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [isDrawing, setIsDrawing] = useState(false)
  const [winner, setWinner] = useState<Pick | null>(null)
  const [pending, setPending] = useState<Pick | null>(null)
  const [pendingWinners, setPendingWinners] = useState<Pick[]>([])
  const [winners, setWinners] = useState<Pick[]>([])
  const [teamPlan, setTeamPlan] = useState<TeamPlan | null>(null)
  const [resultOpen, setResultOpen] = useState(false)
  const [playOpen, setPlayOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [sideOpen, setSideOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<number | undefined>(undefined)
  useEffect(() => { localStorage.setItem(STORAGE, JSON.stringify(data)) }, [data])
  useEffect(() => { localStorage.setItem('lucky-sound-v1', soundEnabled ? 'on' : 'off') }, [soundEnabled])
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  useEffect(() => {
    if (!resultOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setResultOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKeyDown) }
  }, [resultOpen])
  useEffect(() => {
    if (!playOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [playOpen])
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(document.fullscreenElement === resultRef.current)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])
  const closeResults = () => { if (document.fullscreenElement === resultRef.current) void document.exitFullscreen(); setResultOpen(false) }
  const toggleFullscreen = () => {
    if (document.fullscreenElement === resultRef.current) void document.exitFullscreen()
    else void resultRef.current?.requestFullscreen()
  }
  const update = (part: Partial<Saved>) => setData(current => ({ ...current, ...part }))
  const picks = useMemo<Pick[]>(() => {
    if (target === 'custom') return [...new Set(data.custom.split(/\n/).map(x => x.trim()).filter(Boolean))].map((label, i) => ({ id: String(i), label, key: label }))
    if (target === 'inputNumber') {
      const start = Math.max(1, Math.floor(Number(data.numberStart) || 1))
      const end = Math.min(999, Math.floor(Number(data.numberEnd) || 0))
      return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => ({ id: String(start + i), label: `${start + i}번`, key: String(start + i) }))
    }
    if (target === 'group') return data.groupNames.map((label, i) => ({ id: String(i), label: label.trim() || `${i + 1}모둠`, detail: `${data.students.filter(x => x.group === i).length}명`, key: String(i) }))
    return data.students.filter(s => s.number.trim() && s.name.trim() && (target !== 'girls' || /^(여|여자|여학생|f|female)$/i.test(s.gender.trim())) && (target !== 'boys' || /^(남|남자|남학생|m|male)$/i.test(s.gender.trim()))).map(s => ({ id: s.id, label: target === 'number' ? `${s.number}번` : s.name, detail: target === 'number' ? s.name : `${s.number}번`, key: s.id }))
  }, [target, data.students, data.groupNames, data.custom, data.numberStart, data.numberEnd])
  const needSetup = target === 'custom' ? '한 줄에 하나씩 항목을 입력해 주세요.' : target === 'inputNumber' ? '시작 번호와 마지막 번호를 확인해 주세요.' : target === 'girls' || target === 'boys' ? '교사용 설정에서 학생 명부와 성별을 등록해 주세요.' : '교사용 설정에서 학생 명부를 등록해 주세요.'
  const drawCount = Math.min(picks.length, Math.max(1, Number(target === 'group' ? data.groupDrawCount : target === 'inputNumber' ? data.numberDrawCount : target === 'custom' ? data.customDrawCount : data.studentDrawCount) || 1))
  const selectTeacher = () => { setSideOpen(false); if (authorized) setSection('settings'); else { setLoginOpen(true); setLoginError('') } }
  const login = async (event: React.FormEvent) => {
    event.preventDefault()
    const current = await ensurePassword()
    if (await hashPassword(password, current.salt) === current.hash) {
      sessionStorage.setItem('lucky-teacher', 'yes'); setAuthorized(true); setLoginOpen(false); setSection('settings'); setPassword(''); setLoginError('')
    } else setLoginError('비밀번호가 맞지 않아요. 다시 확인해 주세요.')
  }
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    const current = await ensurePassword()
    if (await hashPassword(oldPassword, current.salt) !== current.hash) { setNotice('현재 비밀번호가 맞지 않아요.'); return }
    if (newPassword.length < 6) { setNotice('새 비밀번호는 6자 이상으로 입력해 주세요.'); return }
    const salt = uid(); localStorage.setItem(AUTH, JSON.stringify({ salt, hash: await hashPassword(newPassword, salt) }))
    setOldPassword(''); setNewPassword(''); setNotice('비밀번호를 변경했어요.')
  }
  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const students = parseRoster(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' }), data.groupNames.length)
      update({ students, counts: {}, history: [], recent: {}, teams: [] }); setNotice(`${students.length}명의 학생을 불러왔어요.`)
    } catch (error) { setNotice(error instanceof Error ? error.message : '파일을 읽지 못했어요.') }
    if (fileRef.current) fileRef.current.value = ''
  }
  const downloadSample = () => {
    const sheet = XLSX.utils.aoa_to_sheet([['번호', '이름', '성별', '모둠'], [1, '김하늘', '여', 1], [2, '이도윤', '남', 2]])
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, '학생명부'); XLSX.writeFile(book, '학생명부_양식.xlsx')
  }
  const changeMethod = (next: Method) => { window.clearTimeout(timerRef.current); setResultOpen(false); setIsDrawing(false); setWinner(null); setWinners([]); setPending(null); setPendingWinners([]); setTeamPlan(null); setMethod(next) }
  const changeTarget = (next: Target) => { window.clearTimeout(timerRef.current); setResultOpen(false); setIsDrawing(false); setWinner(null); setWinners([]); setPending(null); setPendingWinners([]); setTeamPlan(null); setTarget(next); setPlayOpen(true); if (method === 'teams') update({ teams: [] }) }
  const changeLadderMode = (next: LadderMode) => { window.clearTimeout(timerRef.current); setIsDrawing(false); setWinner(null); setWinners([]); setPending(null); setPendingWinners([]); setLadderMode(next) }
  const startDraw = () => {
    if (isDrawing || !picks.length) return
    setResultOpen(false)
    if (soundEnabled) playStartSound(method)
    if (method === 'teams' && target !== 'group') {
      const shuffled = [...picks]
      for (let i = shuffled.length - 1; i > 0; i--) { const j = randomIndex(i + 1); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]] }
      shuffled.sort((a, b) => (data.counts[`${target}:${a.key}`] || 0) - (data.counts[`${target}:${b.key}`] || 0))
      shuffled.splice(drawCount)
      const teams: TeamResult[] = data.groupNames.map(name => ({ name, members: [] }))
      const assigned = new Map<string, number>()
      const nextCounts = { ...data.counts }
      shuffled.forEach(pick => { nextCounts[`${target}:${pick.key}`] = (nextCounts[`${target}:${pick.key}`] || 0) + 1 })
      const extraOrder = teams.map((_, i) => i)
      for (let i = extraOrder.length - 1; i > 0; i--) { const j = randomIndex(i + 1); [extraOrder[i], extraOrder[j]] = [extraOrder[j], extraOrder[i]] }
      const remaining = teams.map((_, i) => Math.floor(shuffled.length / teams.length) + (extraOrder.slice(0, shuffled.length % teams.length).includes(i) ? 1 : 0))
      const planGroups: number[] = []
      shuffled.forEach(pick => {
        const possible = remaining.map((seats, group) => ({ seats, group, count: nextCounts[`team:${target}:${pick.key}:${group}`] || 0 })).filter(item => item.seats > 0)
        const least = Math.min(...possible.map(item => item.count))
        const choices = possible.filter(item => item.count === least)
        const group = choices[randomIndex(choices.length)].group
        remaining[group]--
        planGroups.push(group)
        nextCounts[`team:${target}:${pick.key}:${group}`] = (nextCounts[`team:${target}:${pick.key}:${group}`] || 0) + 1
        teams[group].members.push(pick.label); assigned.set(pick.id, group)
      })
      setTeamPlan({ entries: shuffled, groups: planGroups, names: teams.map(team => team.name) })
      setWinner(null); setWinners([]); setPending(null); setPendingWinners([]); setIsDrawing(true)
      timerRef.current = window.setTimeout(() => {
        setData(current => ({ ...current, teams, counts: nextCounts,
          students: target === 'custom' ? current.students : current.students.map(student => ({ ...student, group: assigned.get(student.id) ?? student.group })),
          history: [{ label: `${shuffled.length}명 팀 배정`, detail: `${teams.length}개 모둠`, method, target, at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) }, ...current.history].slice(0, 30),
        }))
        setIsDrawing(false)
        if (soundEnabled) playFinishSound(method)
        setResultOpen(true)
      }, Math.max(3800, 1000 + shuffled.length * 580 + 550))
      return
    }
    const isOrder = method === 'ladder' && ladderMode === 'order'
    const scope = method === 'ladder' ? `${target}:ladder:${ladderMode}` : target
    const counts = { ...data.counts }
    const selected: Pick[] = []
    const remaining = [...picks]
    for (let i = 0; i < (isOrder ? picks.length : drawCount); i++) {
      const countKey = (pick: Pick) => isOrder ? `${scope}:${pick.key}:${i}` : `${scope}:${pick.key}`
      const min = Math.min(...remaining.map(pick => counts[countKey(pick)] || 0))
      let candidates = remaining.filter(pick => (counts[countKey(pick)] || 0) === min)
      const recent = data.recent[scope] || []
      const fresh = isOrder ? [] : candidates.filter(pick => !recent.includes(pick.key))
      if (fresh.length) candidates = fresh
      const picked = candidates[randomIndex(candidates.length)]
      selected.push(picked)
      remaining.splice(remaining.findIndex(pick => pick.key === picked.key), 1)
      counts[countKey(picked)] = (counts[countKey(picked)] || 0) + 1
    }
    if (method === 'teams' && target === 'group') setTeamPlan({ entries: selected.slice(0, 12), groups: selected.slice(0, 12).map(pick => Number(pick.id)), names: data.groupNames })
    setWinner(null); setWinners([]); setPending(selected[0]); setPendingWinners(selected); setIsDrawing(true)
    timerRef.current = window.setTimeout(() => {
      setWinner(selected[0]); setWinners(selected); setPending(null); setPendingWinners([]); setIsDrawing(false)
      if (soundEnabled) playFinishSound(method, method === 'ladder' && ladderMode === 'penalty')
      setResultOpen(true)
      setData(current => ({ ...current,
        counts,
        recent: isOrder ? current.recent : { ...current.recent, [scope]: [...(current.recent[scope] || []), ...selected.map(pick => pick.key)].slice(-Math.max(1, Math.floor(picks.length / 3))) },
        history: [{ label: isOrder ? selected.slice(0, 4).map(pick => pick.label).join(' → ') + (selected.length > 4 ? '…' : '') : selected.map(pick => pick.label).join(' · '), detail: isOrder ? `${selected.length}개 순서 정하기` : selected.length > 1 ? `${selected.length}개 선출` : selected[0].detail, method, target, mode: method === 'ladder' ? ladderMode : undefined, at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) }, ...current.history].slice(0, 30),
      }))
    }, method === 'running' ? 6500 : method === 'teams' ? Math.max(3400, 1000 + selected.length * 580 + 550) : method === 'ladder' ? 2500 : 1900)
  }
  useEffect(() => {
    if (section !== 'draw') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return
      const focused = event.target
      if (focused instanceof HTMLElement && (focused.closest('button,input,textarea,select') || focused.isContentEditable)) return
      event.preventDefault()
      startDraw()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [section, isDrawing, picks, method, target, data])
  const removeStudent = (id: string) => update({ students: data.students.filter(x => x.id !== id) })
  const setStudent = (id: string, field: keyof Student, value: string | number) => update({ students: data.students.map(x => x.id === id ? { ...x, [field]: value } : x) })
  const setGroupCount = (value: number) => {
    const count = Math.max(1, Math.min(12, value))
    const names = Array.from({ length: count }, (_, i) => data.groupNames[i] || `${i + 1}모둠`)
    update({ groupNames: names, teams: [], students: data.students.map((x, i) => ({ ...x, group: x.group < count ? x.group : i % count })) })
  }
  const methodInfo = METHOD[method]
  const isLadderOrder = method === 'ladder' && ladderMode === 'order'
  const renderLadderModes = () => method === 'ladder' && <div className="ladder-modes" aria-label="사다리타기 방식">{(Object.keys(LADDER_MODE) as LadderMode[]).map(mode => <button key={mode} className={ladderMode === mode ? 'selected' : ''} disabled={isDrawing} onClick={() => changeLadderMode(mode)}>{mode === 'penalty' ? '😵' : mode === 'winner' ? '🏆' : '🔢'} {LADDER_MODE[mode]}</button>)}</div>
  return <div className="app-shell">
    <aside className={`sidebar ${sideOpen ? 'open' : ''}`}>
      <div className="brand" onClick={() => { setSection('draw'); setSideOpen(false) }}><span className="brand-symbol">✿</span><div><strong>두근두근</strong><small>뽑기 교실</small></div></div>
      <div className="nav-label">놀이터</div>
      <button className={`nav-item ${section === 'draw' ? 'active' : ''}`} onClick={() => { setSection('draw'); setSideOpen(false) }}><WandSparkles size={20}/><span>랜덤 뽑기</span><span className="nav-dot" /></button>
      <div className="nav-label second">선생님 공간</div>
      <button className={`nav-item ${section === 'settings' ? 'active' : ''}`} onClick={selectTeacher}><Settings2 size={20}/><span>교사용 설정</span></button>
      <div className="sidebar-bottom"><div className="sidebar-illustration"><span>✦</span><span>☁</span><span>✿</span></div><strong>오늘은 누가 뽑힐까?</strong><p>작은 설렘이 가득한 우리 교실</p></div>
    </aside>
    {sideOpen && <div className="side-scrim" onClick={() => setSideOpen(false)} />}
    <main className="main">
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="메뉴" onClick={() => setSideOpen(true)}><Menu size={22}/></button><div className="breadcrumb">우리 반 놀이터 <span>/</span> <strong>{section === 'draw' ? '랜덤 뽑기' : '교사용 설정'}</strong></div><div className="top-actions"><span className="top-date">매일이 특별한 우리 반 ✨</span><button className="teacher-pill" onClick={selectTeacher}><LockKeyhole size={15}/>{authorized ? '설정 열기' : '교사용'}</button></div></header>
      {section === 'draw' ? <div className="content">
        <section className="hero"><div className="hero-copy"><div className="hero-tag"><Sparkles size={14}/> 오늘의 행운 주인공은?</div><h1>두근두근,<br/><em>누가 뽑힐까요?</em></h1><p>재미있는 방법을 고르고, 시작 버튼을 눌러 보세요!</p></div><div className="hero-art" aria-hidden="true"><span className="hero-star one">✦</span><span className="hero-star two">✳</span><span className="hero-star three">✦</span><div className="hero-cloud cloud-a"/><div className="hero-cloud cloud-b"/><div className="hero-mascot"><div className="mascot-ear left"/><div className="mascot-ear right"/><div className="mascot-face"><i/><i/><b>ᴗ</b></div></div><div className="hero-ball">?</div></div></section>
        <div className="section-heading"><div><span className="eyebrow">STEP 01</span><h2>어떤 방법으로 뽑을까요?</h2></div><span className="heading-hint">마음에 드는 놀이를 선택해요 <ArrowRight size={15}/></span></div>
        <div className="method-grid">{METHOD_ORDER.map(key => <button key={key} className={`method-card ${METHOD[key].color} ${method === key ? 'selected' : ''}`} onClick={() => changeMethod(key)}><span className="method-icon">{METHOD[key].icon}</span><strong>{METHOD[key].name}</strong><small>{METHOD[key].sub}</small><span className="method-check">{method === key ? <Check size={14} strokeWidth={3}/> : <ArrowRight size={15}/>}</span></button>)}</div>
        <div className="section-heading target-heading"><div><span className="eyebrow">STEP 02</span><h2>어떻게 선출할까요?</h2></div></div>
        <div className="target-row">{TARGET_ORDER.map(key => <button key={key} className={`target-chip ${target === key ? 'selected' : ''}`} onClick={() => changeTarget(key)}><span className="target-icon" aria-hidden="true">{TARGET_ICON[key]}</span><span>{TARGET[key]}</span></button>)}</div>
        <div className="bottom-grid"><section className="play-card"><div className="play-header"><div><span className="play-kicker"><span className="live-dot"/> 준비 완료</span><h2>{methodInfo.icon} {methodInfo.name} <span>× {TARGET[target]}</span></h2></div><span className="players-count"><Users size={16}/>{picks.length}개 항목</span></div>
          {renderLadderModes()}
          <div className="draw-options">
            {target === 'group' && <label>모둠 수<input type="number" min="1" max="12" value={data.groupNames.length} disabled={isDrawing} onChange={e => { setGroupCount(Number(e.target.value)); setWinner(null); setWinners([]) }}/></label>}
            {target === 'inputNumber' && <><label>시작 번호<input id="number-start" type="number" min="1" max="999" value={data.numberStart} disabled={isDrawing} onChange={e => { update({ numberStart: Math.max(1, Math.min(999, Number(e.target.value) || 1)) }); setWinner(null); setWinners([]) }}/></label><label>마지막 번호<input type="number" min="1" max="999" value={data.numberEnd} disabled={isDrawing} onChange={e => { update({ numberEnd: Math.max(1, Math.min(999, Number(e.target.value) || 1)) }); setWinner(null); setWinners([]) }}/></label></>}
            {!(method === 'ladder' && ladderMode === 'order') && <label>한 번에 뽑을 {target === 'group' ? '모둠' : target === 'inputNumber' ? '번호' : target === 'custom' ? '항목' : '학생'} 수<input type="number" min="1" max={Math.max(1, picks.length)} value={target === 'group' ? data.groupDrawCount : target === 'inputNumber' ? data.numberDrawCount : target === 'custom' ? data.customDrawCount : data.studentDrawCount} disabled={isDrawing} onChange={e => { const value = Math.max(1, Math.min(Math.max(1, picks.length), Number(e.target.value) || 1)); update(target === 'group' ? { groupDrawCount: value } : target === 'inputNumber' ? { numberDrawCount: value } : target === 'custom' ? { customDrawCount: value } : { studentDrawCount: value }); setWinner(null); setWinners([]) }}/></label>}
          </div>
          {target === 'inputNumber' && data.numberStart > data.numberEnd && <p className="draw-warning">마지막 번호는 시작 번호 이상이어야 해요.</p>}
          {target === 'custom' && <div className="custom-entry"><label htmlFor="custom-items">뽑을 내용을 적어주세요</label><textarea id="custom-items" value={data.custom} onChange={e => { update({ custom: e.target.value }); setWinner(null); setWinners([]) }} placeholder={'예: 청소 당번\n칠판 지우기\n발표 순서'} /><small>한 줄에 하나씩 입력해 주세요.</small></div>}
          {!playOpen && <GameStage method={method} picks={picks} drawing={isDrawing} winners={winners} pending={pending} pendingWinners={pendingWinners} teams={target === 'group' ? [] : data.teams || []} teamPlan={teamPlan} teamNames={data.groupNames} drawCount={drawCount} ladderMode={ladderMode} needSetup={needSetup} onDraw={startDraw} onShuffle={() => { if (soundEnabled) playShuffleSound(method) }} onSetup={() => target === 'custom' ? document.getElementById('custom-items')?.focus() : target === 'inputNumber' ? document.getElementById('number-start')?.focus() : selectTeacher()} setupLabel={target === 'custom' ? '항목 입력하기' : target === 'inputNumber' ? '번호 확인하기' : '명부 등록하기'} />}
          {winners.length > 1 && !isDrawing && <div className="multi-results" role="status"><strong>{isLadderOrder ? '순서 정하기 결과' : '선출 결과'} · {winners.length}개</strong><div>{winners.map(pick => <span key={pick.key}>{pick.label}</span>)}</div></div>}
          {method === 'teams' && target !== 'group' && (data.teams?.length || 0) > 0 && !isDrawing && <div className="team-results">{data.teams!.map((team, i) => <div key={i} className={`team-result team-result-${i % 4}`}><strong>{team.name} <small>{team.members.length}명</small></strong><p>{team.members.join(' · ') || '배정된 친구 없음'}</p></div>)}</div>}
          <div className="play-footer"><p><CircleHelp size={16}/>{method === 'teams' && target !== 'group' ? '인원을 골고루 나누고 학생 명부의 모둠도 바꿔요.' : '적게 뽑힌 항목을 먼저 골라 골고루 나오게 해요.'}</p>{!isDrawing && (winner || (method === 'teams' && target !== 'group' && data.teams?.length)) && <button className="result-reopen" onClick={() => setResultOpen(true)}>결과 크게 보기 ↗</button>}<button className="draw-button" disabled={!picks.length || isDrawing} onClick={startDraw}>{isDrawing ? '뽑는 중...' : method === 'teams' && target !== 'group' ? '팀 배정 시작!' : isLadderOrder ? '순서 다시 정하기' : winner ? '다시 뽑기' : '뽑기 시작!'} <Sparkles size={18}/></button></div>
        </section><aside className="history-card"><div className="history-head"><div><span className="history-icon"><History size={20}/></span><h3>최근 뽑기</h3></div><button title="기록 지우기" aria-label="기록 지우기" onClick={() => update({ history: [] })}><RotateCcw size={17}/></button></div>{data.history.length ? <div className="history-list">{data.history.slice(0, 7).map((item, i) => <div className="history-item" key={`${i}-${item.at}`}><span className="history-avatar">{METHOD[item.method]?.icon || '🎈'}</span><div><strong>{item.label}</strong><small>{item.method === 'ladder' && item.mode ? LADDER_MODE[item.mode] : METHOD[item.method]?.name || '뽑기'} · {TARGET[item.target] || '선출'}</small></div><time>{item.at}</time></div>)}</div> : <div className="history-empty"><span>🎈</span><strong>아직 뽑기 기록이 없어요</strong><p>첫 번째 주인공을 뽑아 볼까요?</p></div>}<div className="history-foot"><Trophy size={17}/> 모두에게 공평한 즐거움!</div></aside></div>
      </div> : <div className="content settings-content"><div className="settings-title"><button className="back-link" onClick={() => setSection('draw')}><ArrowLeft size={17}/> 뽑기 화면으로</button><h1>선생님 설정 <span>⚙️</span></h1><p>우리 반 명부와 모둠을 준비해 주세요.</p></div>
        {notice && <div className="notice" role="status"><Check size={17}/>{notice}<button onClick={() => setNotice('')}><X size={16}/></button></div>}
        <div className="settings-grid"><section className="settings-card roster-card"><div className="settings-card-head"><span className="settings-icon mint"><ClipboardList size={21}/></span><div><h2>학생 명부</h2><p>엑셀 파일을 불러오거나 직접 추가할 수 있어요.</p></div></div><div className="upload-zone" onClick={() => fileRef.current?.click()}><UploadCloud size={30}/><strong>학생 명부 파일을 올려주세요</strong><p>.xlsx, .xls, .csv 파일 · 첫 줄에 번호, 이름, 성별 열</p><button>파일 선택하기 <ArrowRight size={15}/></button><input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={e => importFile(e.target.files?.[0])} hidden /></div><button className="sample-link" onClick={downloadSample}><Download size={15}/> 엑셀 양식 내려받기</button><div className="roster-head"><strong>등록된 학생 <span>{data.students.length}명</span></strong><button onClick={() => update({ students: [...data.students, { id: uid(), number: String(data.students.length + 1), name: '', gender: '', group: data.students.length % data.groupNames.length }] })}><Plus size={16}/> 학생 추가</button></div><div className="roster-table-wrap"><table className="roster-table"><thead><tr><th>번호</th><th>이름</th><th>성별</th><th>모둠</th><th></th></tr></thead><tbody>{data.students.map(s => <tr key={s.id}><td><input aria-label="번호" value={s.number} onChange={e => setStudent(s.id, 'number', e.target.value)}/></td><td><input aria-label="이름" value={s.name} onChange={e => setStudent(s.id, 'name', e.target.value)}/></td><td><input aria-label="성별" value={s.gender} onChange={e => setStudent(s.id, 'gender', e.target.value)}/></td><td><select aria-label="모둠" value={s.group} onChange={e => setStudent(s.id, 'group', Number(e.target.value))}>{data.groupNames.map((name, i) => <option key={i} value={i}>{name}</option>)}</select></td><td><button aria-label={`${s.name || '학생'} 삭제`} onClick={() => removeStudent(s.id)}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{!data.students.length && <div className="table-empty">명부를 올리면 학생들이 여기에 보여요.</div>}</div></section>
        <div className="settings-column"><section className="settings-card"><div className="settings-card-head"><span className="settings-icon lavender"><Users size={21}/></span><div><h2>모둠 설정</h2><p>모둠 수와 이름을 바꿀 수 있어요.</p></div></div><label className="field-label">모둠 수</label><div className="number-stepper"><button onClick={() => setGroupCount(data.groupNames.length - 1)} disabled={data.groupNames.length <= 1}>−</button><strong>{data.groupNames.length}개 모둠</strong><button onClick={() => setGroupCount(data.groupNames.length + 1)} disabled={data.groupNames.length >= 12}>＋</button></div><div className="group-fields">{data.groupNames.map((name, i) => <label key={i}><span className={`group-dot dot-${i % 4}`}>{i + 1}</span><input aria-label={`${i + 1}모둠 이름`} value={name} onChange={e => update({ groupNames: data.groupNames.map((x, n) => n === i ? e.target.value : x) })}/></label>)}</div></section>
        <section className="settings-card"><div className="settings-card-head"><span className="settings-icon peach-icon"><ShieldCheck size={21}/></span><div><h2>비밀번호 변경</h2><p>교사용 화면 비밀번호를 변경해요.</p></div></div><form className="password-form" onSubmit={changePassword}><label>현재 비밀번호<input type="password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required/></label><label>새 비밀번호<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={6} required/></label><button type="submit">비밀번호 변경 <ArrowRight size={16}/></button></form></section></div></div><div className="privacy-note"><LockKeyhole size={16}/> 이 브라우저에 명부와 설정이 저장됩니다. 다른 기기에는 자동으로 공유되지 않아요. 공용 기기에서는 사용 후 브라우저 데이터를 지워 주세요.</div>
      </div>}
    </main>
    <footer className="copyright-badge">© {new Date().getFullYear()} 두근두근 뽑기 교실</footer>
    {playOpen && section === 'draw' && <div className={`play-screen play-screen-${method}`} role="dialog" aria-modal="true" aria-labelledby="play-title"><div className="play-screen-top"><div><span>✿ 두근두근 뽑기 교실</span><h2 id="play-title">{methodInfo.icon} {methodInfo.name} <small>× {TARGET[target]}</small></h2></div><div className="play-screen-top-actions"><button className="sound-toggle" aria-pressed={soundEnabled} onClick={() => setSoundEnabled(value => !value)}>{soundEnabled ? "🔊 효과음 켜짐" : "🔇 효과음 꺼짐"}</button><button onClick={() => { window.clearTimeout(timerRef.current); setIsDrawing(false); setPlayOpen(false) }}>← 선택 화면으로</button></div></div><div className="play-screen-stage"><GameStage method={method} picks={picks} drawing={isDrawing} winners={winners} pending={pending} pendingWinners={pendingWinners} teams={target === 'group' ? [] : data.teams || []} teamPlan={teamPlan} teamNames={data.groupNames} drawCount={drawCount} ladderMode={ladderMode} needSetup={needSetup} onDraw={startDraw} onShuffle={() => { if (soundEnabled) playShuffleSound(method) }} onSetup={() => { setPlayOpen(false); target === 'custom' ? document.getElementById('custom-items')?.focus() : target === 'inputNumber' ? document.getElementById('number-start')?.focus() : selectTeacher() }} setupLabel={target === 'custom' ? '항목 입력하기' : target === 'inputNumber' ? '번호 확인하기' : '명부 등록하기'} /></div><div className="play-screen-controls">{renderLadderModes()}<div className="play-screen-fields">{target === 'group' && <label>모둠 수<input type="number" min="1" max="12" value={data.groupNames.length} disabled={isDrawing} onChange={e => { setGroupCount(Number(e.target.value)); setWinner(null); setWinners([]) }}/></label>}{target === 'inputNumber' && <><label>시작 번호<input type="number" min="1" max="999" value={data.numberStart} disabled={isDrawing} onChange={e => { update({ numberStart: Math.max(1, Math.min(999, Number(e.target.value) || 1)) }); setWinner(null); setWinners([]) }}/></label><label>마지막 번호<input type="number" min="1" max="999" value={data.numberEnd} disabled={isDrawing} onChange={e => { update({ numberEnd: Math.max(1, Math.min(999, Number(e.target.value) || 1)) }); setWinner(null); setWinners([]) }}/></label></>}{target === 'custom' && <label className="play-screen-custom">한 줄에 하나씩 입력<textarea value={data.custom} disabled={isDrawing} onChange={e => { update({ custom: e.target.value }); setWinner(null); setWinners([]) }} placeholder={'청소 당번\n발표 순서'} /></label>}{!(method === 'ladder' && ladderMode === 'order') && <label>한 번에 뽑을 {target === 'group' ? '모둠' : target === 'inputNumber' ? '번호' : target === 'custom' ? '항목' : '학생'} 수<input type="number" min="1" max={Math.max(1, picks.length)} value={target === 'group' ? data.groupDrawCount : target === 'inputNumber' ? data.numberDrawCount : target === 'custom' ? data.customDrawCount : data.studentDrawCount} disabled={isDrawing} onChange={e => { const value = Math.max(1, Math.min(Math.max(1, picks.length), Number(e.target.value) || 1)); update(target === 'group' ? { groupDrawCount: value } : target === 'inputNumber' ? { numberDrawCount: value } : target === 'custom' ? { customDrawCount: value } : { studentDrawCount: value }); setWinner(null); setWinners([]) }}/></label>}</div><div className="play-screen-actions"><span>{isDrawing ? '추첨 장면을 지켜봐 주세요!' : `${picks.length}개 항목 준비 완료`}</span><button disabled={!picks.length || isDrawing} onClick={startDraw}>{isDrawing ? '진행 중…' : method === 'teams' && target !== 'group' ? '팀 추첨 시작!' : isLadderOrder ? '순서 정하기 시작!' : '뽑기 시작!'}</button></div></div></div>}
    {resultOpen && <div className="result-screen" ref={resultRef} role="dialog" aria-modal="true" aria-labelledby="result-title"><div className="result-toolbar"><span>✿ 두근두근 뽑기 교실</span><div><button onClick={toggleFullscreen}>{isFullscreen ? '전체 화면 종료' : '전체 화면'}</button><button autoFocus onClick={closeResults} aria-label="결과 화면 닫기"><X size={23}/></button></div></div><div className="result-panel"><div className="result-stars" aria-hidden="true">✦ ✧ ✦</div><p className="result-kicker">{METHOD[method].icon} {METHOD[method].name} · {TARGET[target]}{method === 'ladder' ? ` · ${LADDER_MODE[ladderMode]}` : ''}</p><h2 id="result-title">{method === 'teams' && target !== 'group' ? '모둠 배정 결과' : isLadderOrder ? '순서 정하기 결과' : method === 'ladder' && ladderMode === 'penalty' ? '뽑힌 벌칙자' : method === 'ladder' ? '뽑힌 당첨자' : '오늘의 주인공'}</h2>{method === 'teams' && target !== 'group' ? <div className="result-team-grid">{(data.teams || []).map((team, i) => <div className="result-team" key={i}><strong>{team.name} <small>{team.members.length}명</small></strong><p>{team.members.join(' · ') || '배정된 친구 없음'}</p></div>)}</div> : <div className={`result-winners ${isLadderOrder ? 'order' : winners.length === 1 ? 'single' : ''}`}>{winners.map((pick, i) => <div className="result-winner" key={pick.key}><small>{isLadderOrder ? `${i + 1}번째 순서` : winners.length > 1 ? `${i + 1}번째 선출` : method === 'ladder' && ladderMode === 'penalty' ? '벌칙자' : '축하해요!'}</small><strong>{pick.label}</strong>{pick.detail && <span>{pick.detail}</span>}</div>)}</div>}<p className="result-note">{method === 'teams' && target !== 'group' ? '우리 모둠과 함께 즐겁게 시작해요!' : isLadderOrder ? '위에서부터 차례대로 진행해요.' : method === 'ladder' && ladderMode === 'penalty' ? '다음 기회에는 행운이 함께하길!' : '짝짝짝! 모두 함께 축하해 주세요 👏'}</p></div><div className="result-bottom"><button onClick={closeResults}>닫기</button><button onClick={() => { closeResults(); startDraw() }}>다시 뽑기 ✨</button></div></div>}
    {loginOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setLoginOpen(false) }}><form className="login-modal" onSubmit={login}><button className="modal-close" type="button" onClick={() => setLoginOpen(false)}><X size={21}/></button><div className="modal-icon"><LockKeyhole size={27}/></div><h2>선생님, 안녕하세요!</h2><p>교사용 설정을 열려면 비밀번호를 입력해 주세요.</p><label>비밀번호<input autoFocus type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="비밀번호 입력" /></label>{loginError && <div className="login-error">{loginError}</div>}<button className="login-submit" type="submit">설정 열기 <ArrowRight size={17}/></button>{!localStorage.getItem(AUTH) && <small>처음 비밀번호는 123456! 입니다.</small>}</form></div>}
  </div>
}
export default App
