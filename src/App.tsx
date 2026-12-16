import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, ClipboardList, Crown, Download, FileSpreadsheet, Gift, History, LockKeyhole, Menu, Plus, RotateCcw, Settings2, ShieldCheck, Shuffle, Sparkles, Star, Trash2, Trophy, UploadCloud, Users, WandSparkles, X } from 'lucide-react'
import * as XLSX from 'xlsx'

type Student = { id: string; number: string; name: string; gender: string; group: number }
type Method = 'claw' | 'race' | 'ticket' | 'ladder'
type Target = 'name' | 'number' | 'group' | 'custom'
type Pick = { id: string; label: string; detail?: string; key: string }
type Result = { label: string; detail?: string; method: Method; target: Target; at: string }
export type Saved = { students: Student[]; groupNames: string[]; custom: string; counts: Record<string, number>; history: Result[]; recent: Record<string, string[]> }
export type CloudAccount = { email: string; data: Saved; setData: React.Dispatch<React.SetStateAction<Saved>>; signOut: () => Promise<void>; changePassword: (password: string) => Promise<void>; syncState: string }

const STORAGE = 'lucky-classroom-v1'
const AUTH = 'lucky-classroom-password-v1'
const METHOD: Record<Method, { name: string; sub: string; icon: string; color: string }> = {
  claw: { name: '인형 뽑기', sub: '어떤 친구를 집어 올릴까?', icon: '🧸', color: 'peach' },
  race: { name: '카레이싱', sub: '결승선을 먼저 통과해요!', icon: '🏎️', color: 'blue' },
  ticket: { name: '제비뽑기', sub: '두근두근 종이를 펼쳐요', icon: '🎟️', color: 'yellow' },
  ladder: { name: '사다리타기', sub: '선을 따라 결과를 찾아요', icon: '🪜', color: 'purple' },
}
const TARGET: Record<Target, string> = { name: '이름', number: '번호', group: '모둠', custom: '직접 입력' }
export const defaultSaved: Saved = { students: [], groupNames: ['햇살 모둠', '구름 모둠', '별빛 모둠', '무지개 모둠'], custom: '', counts: {}, history: [], recent: {} }
export const readSaved = (): Saved => { try { return { ...defaultSaved, ...JSON.parse(localStorage.getItem(STORAGE) || '{}') } } catch { return defaultSaved } }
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
function App({ cloud }: { cloud?: CloudAccount }) {
  const [localData, setLocalData] = useState<Saved>(readSaved)
  const data = cloud ? cloud.data : localData
  const setData = cloud ? cloud.setData : setLocalData
  const [method, setMethod] = useState<Method>('claw')
  const [target, setTarget] = useState<Target>('name')
  const [section, setSection] = useState<'draw' | 'settings'>('draw')
  const [localAuthorized, setAuthorized] = useState(sessionStorage.getItem('lucky-teacher') === 'yes')
  const authorized = cloud ? true : localAuthorized
  const [loginOpen, setLoginOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [isDrawing, setIsDrawing] = useState(false)
  const [winner, setWinner] = useState<Pick | null>(null)
  const [sideOpen, setSideOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<number | undefined>(undefined)
  useEffect(() => { if (!cloud) localStorage.setItem(STORAGE, JSON.stringify(localData)) }, [localData, cloud])
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  const update = (part: Partial<Saved>) => setData(current => ({ ...current, ...part }))
  const picks = useMemo<Pick[]>(() => {
    if (target === 'custom') return [...new Set(data.custom.split(/[\n,]+/).map(x => x.trim()).filter(Boolean))].map((label, i) => ({ id: String(i), label, key: label }))
    if (target === 'group') return data.groupNames.map((label, i) => ({ id: String(i), label: label.trim() || `${i + 1}모둠`, detail: `${data.students.filter(x => x.group === i).length}명`, key: String(i) })).filter(x => Number(x.detail?.replace('명', '')) > 0)
    return data.students.filter(s => s.number.trim() && s.name.trim()).map(s => ({ id: s.id, label: target === 'number' ? `${s.number}번` : s.name, detail: target === 'number' ? s.name : `${s.number}번`, key: s.id }))
  }, [target, data.students, data.groupNames, data.custom])
  const needSetup = target === 'custom' ? '직접 뽑을 내용을 입력해 주세요.' : '교사용 설정에서 학생 명부를 등록해 주세요.'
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
    if (cloud) {
      if (newPassword.length < 8) { setNotice('새 비밀번호는 8자 이상으로 입력해 주세요.'); return }
      try { await cloud.changePassword(newPassword); setNewPassword(''); setNotice('계정 비밀번호를 변경했어요.') }
      catch (error) { setNotice(error instanceof Error ? error.message : '비밀번호를 변경하지 못했어요.') }
      return
    }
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
      update({ students, counts: {}, history: [], recent: {} }); setNotice(`${students.length}명의 학생을 불러왔어요.`)
    } catch (error) { setNotice(error instanceof Error ? error.message : '파일을 읽지 못했어요.') }
    if (fileRef.current) fileRef.current.value = ''
  }
  const downloadSample = () => {
    const sheet = XLSX.utils.aoa_to_sheet([['번호', '이름', '성별', '모둠'], [1, '김하늘', '여', 1], [2, '이도윤', '남', 2]])
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, '학생명부'); XLSX.writeFile(book, '학생명부_양식.xlsx')
  }
  const startDraw = () => {
    if (isDrawing || !picks.length) return
    const scope = target
    const counts = data.counts
    const min = Math.min(...picks.map(pick => counts[`${scope}:${pick.key}`] || 0))
    let candidates = picks.filter(pick => (counts[`${scope}:${pick.key}`] || 0) === min)
    const last = data.recent[scope] || []
    const fresh = candidates.filter(pick => !last.includes(pick.key))
    if (fresh.length) candidates = fresh
    const selected = candidates[randomIndex(candidates.length)]
    setWinner(null); setIsDrawing(true)
    timerRef.current = window.setTimeout(() => {
      setWinner(selected); setIsDrawing(false)
      setData(current => ({ ...current,
        counts: { ...current.counts, [`${scope}:${selected.key}`]: (current.counts[`${scope}:${selected.key}`] || 0) + 1 },
        recent: { ...current.recent, [scope]: [...(current.recent[scope] || []), selected.key].slice(-Math.max(1, Math.floor(picks.length / 3))) },
        history: [{ label: selected.label, detail: selected.detail, method, target, at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) }, ...current.history].slice(0, 30),
      }))
    }, method === 'race' ? 2300 : 1700)
  }
  const removeStudent = (id: string) => update({ students: data.students.filter(x => x.id !== id) })
  const setStudent = (id: string, field: keyof Student, value: string | number) => update({ students: data.students.map(x => x.id === id ? { ...x, [field]: value } : x) })
  const setGroupCount = (value: number) => {
    const count = Math.max(1, Math.min(12, value))
    const names = Array.from({ length: count }, (_, i) => data.groupNames[i] || `${i + 1}모둠`)
    update({ groupNames: names, students: data.students.map((x, i) => ({ ...x, group: x.group < count ? x.group : i % count })) })
  }
  const methodInfo = METHOD[method]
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
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="메뉴" onClick={() => setSideOpen(true)}><Menu size={22}/></button><div className="breadcrumb">우리 반 놀이터 <span>/</span> <strong>{section === 'draw' ? '랜덤 뽑기' : '교사용 설정'}</strong></div><div className="top-actions"><span className="top-date">{cloud ? cloud.syncState : '매일이 특별한 우리 반 ✨'}</span><button className="teacher-pill" onClick={selectTeacher}><LockKeyhole size={15}/>{cloud ? cloud.email : authorized ? '설정 열기' : '교사용'}</button></div></header>
      {section === 'draw' ? <div className="content">
        <section className="hero"><div className="hero-copy"><div className="hero-tag"><Sparkles size={14}/> 오늘의 행운 주인공은?</div><h1>두근두근,<br/><em>누가 뽑힐까요?</em></h1><p>재미있는 방법을 고르고, 시작 버튼을 눌러 보세요!</p></div><div className="hero-art" aria-hidden="true"><span className="hero-star one">✦</span><span className="hero-star two">✳</span><span className="hero-star three">✦</span><div className="hero-cloud cloud-a"/><div className="hero-cloud cloud-b"/><div className="hero-mascot"><div className="mascot-ear left"/><div className="mascot-ear right"/><div className="mascot-face"><i/><i/><b>ᴗ</b></div></div><div className="hero-ball">?</div></div></section>
        <div className="section-heading"><div><span className="eyebrow">STEP 01</span><h2>어떤 방법으로 뽑을까요?</h2></div><span className="heading-hint">마음에 드는 놀이를 선택해요 <ArrowRight size={15}/></span></div>
        <div className="method-grid">{(Object.keys(METHOD) as Method[]).map(key => <button key={key} className={`method-card ${METHOD[key].color} ${method === key ? 'selected' : ''}`} onClick={() => { setMethod(key); setWinner(null) }}><span className="method-icon">{METHOD[key].icon}</span><strong>{METHOD[key].name}</strong><small>{METHOD[key].sub}</small><span className="method-check">{method === key ? <Check size={14} strokeWidth={3}/> : <ArrowRight size={15}/>}</span></button>)}</div>
        <div className="section-heading target-heading"><div><span className="eyebrow">STEP 02</span><h2>무엇을 뽑을까요?</h2></div></div>
        <div className="target-row">{(Object.keys(TARGET) as Target[]).map(key => <button key={key} className={`target-chip ${target === key ? 'selected' : ''}`} onClick={() => { setTarget(key); setWinner(null) }}>{key === 'name' ? '👦' : key === 'number' ? '🔢' : key === 'group' ? '👫' : '✏️'} <span>{TARGET[key]} 뽑기</span></button>)}</div>
        <div className="bottom-grid"><section className="play-card"><div className="play-header"><div><span className="play-kicker"><span className="live-dot"/> 준비 완료</span><h2>{methodInfo.icon} {methodInfo.name} <span>× {TARGET[target]}</span></h2></div><span className="players-count"><Users size={16}/>{picks.length}개 항목</span></div>
          {target === 'custom' && <div className="custom-entry"><label htmlFor="custom-items">뽑을 내용을 적어주세요</label><textarea id="custom-items" value={data.custom} onChange={e => update({ custom: e.target.value })} placeholder={'예: 청소 당번, 칠판 지우기, 발표 순서\n쉼표나 줄바꿈으로 구분해요'} /><small>쉼표 또는 줄바꿈으로 구분해 주세요.</small></div>}
          <div className={`stage ${method} ${isDrawing ? 'drawing' : ''} ${winner ? 'finished' : ''}`}>
            {method === 'claw' && <div className="claw-scene"><div className="claw-hook"><span/></div><div className="toy-row"><span>🐻</span><span>🐰</span><span>🐼</span><span>🐱</span><span>🐸</span></div><div className="machine-base"/></div>}
            {method === 'race' && <div className="race-scene">{['🚙','🏎️','🚕'].map((car, i) => <div className="race-lane" key={i}><span className="race-car">{car}</span><span className="finish-line">▥</span></div>)}</div>}
            {method === 'ticket' && <div className="ticket-scene"><span>✦</span><div className="ticket ticket-one">?</div><div className="ticket ticket-two">?</div><div className="ticket ticket-three">?</div><span>✦</span></div>}
            {method === 'ladder' && <div className="ladder-scene"><div className="ladder-top">●　●　●　●</div><div className="ladder-bars"><i/><i/><i/><i/></div><div className="ladder-bottom">★　★　★　★</div></div>}
            {!picks.length && <div className="empty-overlay"><div>📋</div><strong>뽑을 항목이 아직 없어요</strong><p>{needSetup}</p>{target !== 'custom' && <button onClick={selectTeacher}>명부 등록하기 <ArrowRight size={14}/></button>}</div>}
            {winner && <div className="winner-overlay"><span className="winner-confetti">✦ ✧ ✦</span><small>축하해요! 뽑힌 주인공은</small><strong>{winner.label}</strong>{winner.detail && <span>{winner.detail}</span>}</div>}
          </div>
          <div className="play-footer"><p><CircleHelp size={16}/> 적게 뽑힌 항목을 먼저 골라 골고루 나오게 해요.</p><button className="draw-button" disabled={!picks.length || isDrawing} onClick={startDraw}>{isDrawing ? '뽑는 중...' : winner ? '다시 뽑기' : '뽑기 시작!'} <Sparkles size={18}/></button></div>
        </section><aside className="history-card"><div className="history-head"><div><span className="history-icon"><History size={20}/></span><h3>최근 뽑기</h3></div><button title="기록 지우기" aria-label="기록 지우기" onClick={() => update({ history: [] })}><RotateCcw size={17}/></button></div>{data.history.length ? <div className="history-list">{data.history.slice(0, 7).map((item, i) => <div className="history-item" key={`${i}-${item.at}`}><span className="history-avatar">{METHOD[item.method].icon}</span><div><strong>{item.label}</strong><small>{METHOD[item.method].name} · {TARGET[item.target]} 뽑기</small></div><time>{item.at}</time></div>)}</div> : <div className="history-empty"><span>🎈</span><strong>아직 뽑기 기록이 없어요</strong><p>첫 번째 주인공을 뽑아 볼까요?</p></div>}<div className="history-foot"><Trophy size={17}/> 모두에게 공평한 즐거움!</div></aside></div>
        <footer className="footer">© 두근두근 뽑기 교실 <span>오늘도 즐거운 하루 보내세요 ♡</span></footer>
      </div> : <div className="content settings-content"><div className="settings-title"><button className="back-link" onClick={() => setSection('draw')}><ArrowLeft size={17}/> 뽑기 화면으로</button><h1>선생님 설정 <span>⚙️</span></h1><p>우리 반 명부와 모둠을 준비해 주세요.</p></div>
        {notice && <div className="notice" role="status"><Check size={17}/>{notice}<button onClick={() => setNotice('')}><X size={16}/></button></div>}
        <div className="settings-grid"><section className="settings-card roster-card"><div className="settings-card-head"><span className="settings-icon mint"><ClipboardList size={21}/></span><div><h2>학생 명부</h2><p>엑셀 파일을 불러오거나 직접 추가할 수 있어요.</p></div></div><div className="upload-zone" onClick={() => fileRef.current?.click()}><UploadCloud size={30}/><strong>학생 명부 파일을 올려주세요</strong><p>.xlsx, .xls, .csv 파일 · 첫 줄에 번호, 이름, 성별 열</p><button>파일 선택하기 <ArrowRight size={15}/></button><input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={e => importFile(e.target.files?.[0])} hidden /></div><button className="sample-link" onClick={downloadSample}><Download size={15}/> 엑셀 양식 내려받기</button><div className="roster-head"><strong>등록된 학생 <span>{data.students.length}명</span></strong><button onClick={() => update({ students: [...data.students, { id: uid(), number: String(data.students.length + 1), name: '', gender: '', group: data.students.length % data.groupNames.length }] })}><Plus size={16}/> 학생 추가</button></div><div className="roster-table-wrap"><table className="roster-table"><thead><tr><th>번호</th><th>이름</th><th>성별</th><th>모둠</th><th></th></tr></thead><tbody>{data.students.map(s => <tr key={s.id}><td><input aria-label="번호" value={s.number} onChange={e => setStudent(s.id, 'number', e.target.value)}/></td><td><input aria-label="이름" value={s.name} onChange={e => setStudent(s.id, 'name', e.target.value)}/></td><td><input aria-label="성별" value={s.gender} onChange={e => setStudent(s.id, 'gender', e.target.value)}/></td><td><select aria-label="모둠" value={s.group} onChange={e => setStudent(s.id, 'group', Number(e.target.value))}>{data.groupNames.map((name, i) => <option key={i} value={i}>{name}</option>)}</select></td><td><button aria-label={`${s.name || '학생'} 삭제`} onClick={() => removeStudent(s.id)}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{!data.students.length && <div className="table-empty">명부를 올리면 학생들이 여기에 보여요.</div>}</div></section>
        <div className="settings-column"><section className="settings-card"><div className="settings-card-head"><span className="settings-icon lavender"><Users size={21}/></span><div><h2>모둠 설정</h2><p>모둠 수와 이름을 바꿀 수 있어요.</p></div></div><label className="field-label">모둠 수</label><div className="number-stepper"><button onClick={() => setGroupCount(data.groupNames.length - 1)} disabled={data.groupNames.length <= 1}>−</button><strong>{data.groupNames.length}개 모둠</strong><button onClick={() => setGroupCount(data.groupNames.length + 1)} disabled={data.groupNames.length >= 12}>＋</button></div><div className="group-fields">{data.groupNames.map((name, i) => <label key={i}><span className={`group-dot dot-${i % 4}`}>{i + 1}</span><input aria-label={`${i + 1}모둠 이름`} value={name} onChange={e => update({ groupNames: data.groupNames.map((x, n) => n === i ? e.target.value : x) })}/></label>)}</div></section>
        <section className="settings-card"><div className="settings-card-head"><span className="settings-icon peach-icon"><ShieldCheck size={21}/></span><div><h2>{cloud ? '계정 관리' : '비밀번호 변경'}</h2><p>{cloud ? cloud.email : '교사용 화면 비밀번호를 변경해요.'}</p></div></div><form className="password-form" onSubmit={changePassword}>{!cloud && <label>현재 비밀번호<input type="password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required/></label>}<label>새 비밀번호<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={cloud ? 8 : 6} required/></label><button type="submit">비밀번호 변경 <ArrowRight size={16}/></button></form>{cloud && <button className="signout-button" onClick={cloud.signOut}>로그아웃</button>}</section></div></div><div className="privacy-note"><LockKeyhole size={16}/>{cloud ? '명부와 설정은 이 계정에 저장됩니다. 공용 기기에서는 사용 후 로그아웃해 주세요.' : '이 브라우저에 명부와 설정이 저장됩니다. 다른 기기에는 자동으로 공유되지 않아요. 공용 기기에서는 사용 후 브라우저 데이터를 지워 주세요.'}</div>
      </div>}
    </main>
    {loginOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setLoginOpen(false) }}><form className="login-modal" onSubmit={login}><button className="modal-close" type="button" onClick={() => setLoginOpen(false)}><X size={21}/></button><div className="modal-icon"><LockKeyhole size={27}/></div><h2>선생님, 안녕하세요!</h2><p>교사용 설정을 열려면 비밀번호를 입력해 주세요.</p><label>비밀번호<input autoFocus type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="비밀번호 입력" /></label>{loginError && <div className="login-error">{loginError}</div>}<button className="login-submit" type="submit">설정 열기 <ArrowRight size={17}/></button>{!localStorage.getItem(AUTH) && <small>처음 비밀번호는 123456! 입니다.</small>}</form></div>}
  </div>
}
export default App
