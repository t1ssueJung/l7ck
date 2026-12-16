import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Method, Pick, TeamPlan, TeamResult } from './App'

type Props = {
  method: Method
  picks: Pick[]
  drawing: boolean
  winners: Pick[]
  pending: Pick | null
  teams: TeamResult[]
  teamPlan: TeamPlan | null
  needSetup: string
  onDraw: () => void
  onSetup: () => void
  setupLabel: string
}
const colors = ['rose', 'mint', 'lavender', 'sun', 'sky', 'peach']
const randomIndex = (length: number) => { const bytes = new Uint32Array(1); crypto.getRandomValues(bytes); return bytes[0] % length }
const chooseDisplay = (picks: Pick[], pending: Pick | null, count: number) => {
  const shown = picks.slice(0, count)
  if (pending && !shown.some(p => p.key === pending.key)) shown[shown.length - 1] = pending
  return shown
}
function Ladder({ picks, pending, drawing }: { picks: Pick[]; pending: Pick | null; drawing: boolean }) {
  const signature = `${picks.map(x => x.key).join('|')}:${pending?.key || ''}`
  const board = useMemo(() => {
    const shown = chooseDisplay(picks, pending, 6)
    const n = shown.length
    const rungs: { lane: number; y: number }[] = []
    if (n > 1) for (let row = 0; row < 8; row++) {
      const lane = randomIndex(n - 1)
      rungs.push({ lane, y: 56 + row * 16 })
    }
    const start = Math.max(0, shown.findIndex(x => x.key === pending?.key))
    let lane = start
    const points: string[] = []
    const x = (index: number) => n === 1 ? 300 : 50 + index * (500 / (n - 1))
    points.push(`${x(lane)},39`)
    for (const rung of rungs) {
      points.push(`${x(lane)},${rung.y}`)
      if (rung.lane === lane) lane++
      else if (rung.lane === lane - 1) lane--
      points.push(`${x(lane)},${rung.y}`)
    }
    points.push(`${x(lane)},199`)
    return { shown, rungs, points: points.join(' '), finish: lane, x }
  }, [signature])
  return <div className="ladder-board"><svg viewBox="0 0 600 240" role="img" aria-label="참가자와 당첨 도착지가 있는 사다리">
    {board.shown.map((pick, i) => <g key={pick.key}><text x={board.x(i)} y="22" textAnchor="middle" className="ladder-label">{pick.label.length > 6 ? pick.label.slice(0, 6) + '…' : pick.label}</text><line x1={board.x(i)} y1="37" x2={board.x(i)} y2="199" className="ladder-rail"/><text x={board.x(i)} y="222" textAnchor="middle" className={pending && board.finish === i ? 'ladder-goal active' : 'ladder-goal'}>{pending && board.finish === i ? '★ 당첨' : '✿'}</text></g>)}
    {board.rungs.map((rung, i) => <line key={i} x1={board.x(rung.lane)} x2={board.x(rung.lane + 1)} y1={rung.y} y2={rung.y} className="ladder-rung"/>)}
    {pending && <polyline points={board.points} className={`ladder-path ${drawing ? 'tracing' : ''}`}/>}
  </svg></div>
}
function RunningRace({ picks, pending, drawing }: { picks: Pick[]; pending: Pick | null; drawing: boolean }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    setTick(0)
    if (!drawing) return
    const timer = window.setInterval(() => setTick(current => Math.min(32, current + 1)), 135)
    return () => window.clearInterval(timer)
  }, [drawing, pending?.key])
  const runners = chooseDisplay(picks, pending, 5)
  return <div className="race-scene"><div className="race-sky"><span>☁️</span><strong>{drawing ? tick < 4 ? '출발 준비!' : '달려라, 달려라!' : '모두 출발선에 서 주세요'}</strong><span>☀️</span></div><div className="race-lanes">{runners.map((runner, i) => {
    const t = tick / 32
    const wobble = Math.sin(tick * 1.45 + i * 2.3) * 2.3
    const leaderBoost = pending?.key === runner.key ? Math.max(0, (t - .55) / .45) * 18 : 0
    const progress = drawing ? Math.min(91, 4 + t * (pending?.key === runner.key ? 66 : 62 + i * 2.4) + leaderBoost + wobble) : 4
    return <div className="race-lane" key={runner.key}><div className="race-course"><span className="race-start-line"/><span className="race-finish-line"/><div className="race-sprite" style={{ left: `${progress}%`, '--shirt': ['#fa9dad','#8acbb7','#9f9ae6','#f2bb6d','#7bb9df'][i] } as CSSProperties}><div className="race-runner"><i className="race-head"/><i className="race-body"/><i className="race-arm a"/><i className="race-arm b"/><i className="race-leg a"/><i className="race-leg b"/></div><span className="race-tag">{runner.label}</span></div></div></div>
  })}</div><div className="race-footer"><span>START</span><span>🏁 FINISH</span></div></div>
}
function TeamCrane({ picks, plan, teams, drawing }: { picks: Pick[]; plan: TeamPlan | null; teams: TeamResult[]; drawing: boolean }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    setStep(0)
    if (!drawing || !plan) return
    const timer = window.setInterval(() => setStep(current => Math.min(plan.entries.length, current + 1)), 580)
    return () => window.clearInterval(timer)
  }, [drawing, plan])
  const names = plan?.names || teams.map(team => team.name)
  const active = drawing && plan && step < plan.entries.length ? plan.entries[step] : null
  const destination = plan && active ? (plan.groups[step] + .5) / names.length * 100 : 50
  return <div className="crane-scene"><div className="crane-topline"><span>✦ 두근두근 팀 배정 ✦</span><strong>{drawing && plan ? `${Math.min(step, plan.entries.length)} / ${plan.entries.length} 배정 중` : '기계팔을 움직여 볼까요?'}</strong></div><div className="crane-cable"/>{active && <div key={`${active.key}-${step}`} className="crane-arm" style={{ '--destination': `${destination}%` } as CSSProperties}><div className="crane-rope"/><div className="crane-grip">⌄</div><div className="crane-held">{active.label}</div></div>}{!active && <div className="crane-arm idle"><div className="crane-rope"/><div className="crane-grip">⌄</div></div>}<div className="crane-queue">{(drawing && plan ? plan.entries.slice(step, step + 7) : picks.slice(0, 7)).map((pick, i) => <div className="crane-token" key={pick.key} style={{ '--i': i } as CSSProperties}><span>●</span><small>{pick.label}</small></div>)}</div><div className="crane-bins">{names.map((name, i) => {
    const members = drawing && plan ? plan.entries.filter((_, index) => index < step && plan.groups[index] === i).map(pick => pick.label) : teams[i]?.members || []
    return <div className={`crane-bin bin-${i % 4}`} key={i}><strong>{name}</strong><span>{members.length ? members.slice(-3).join(' · ') : '기다리는 중'}</span></div>
  })}</div></div>
}
export default function GameStage({ method, picks, drawing, winners, pending, teams, teamPlan, needSetup, onDraw, onSetup, setupLabel }: Props) {
  const [shuffling, setShuffling] = useState(false)
  const [pulling, setPulling] = useState(false)
  const shuffle = () => { if (drawing || !picks.length) return; setShuffling(true); window.setTimeout(() => setShuffling(false), 650) }
  const releaseLever = (event: PointerEvent<HTMLButtonElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); if (pulling) { setPulling(false); onDraw() } }
  return <div className={`game-stage game-${method} ${drawing ? 'drawing' : ''} ${shuffling ? 'shuffling' : ''}`}>
    {method === 'gacha' && <><div className="gacha-machine"><div className="gacha-top"><span className="machine-shine"/>{Array.from({ length: 12 }, (_, i) => <button key={i} type="button" aria-label="캡슐 뽑기" className={`capsule cap-${i % 6}`} style={{ left: `${12 + (i % 4) * 24}%`, top: `${23 + Math.floor(i / 4) * 22}%`, rotate: `${(i * 37) % 70 - 35}deg` }} onClick={onDraw}/>)}</div><div className="gacha-body"><span className="machine-brand">LUCKY</span><button className="gacha-knob" onClick={onDraw} aria-label="가챠 손잡이 돌리기"><i/></button><span className="gacha-chute">{drawing ? '🔴' : '✦'}</span></div></div><button className="gacha-shuffle" onClick={shuffle}>↝ 캡슐 섞기</button></>}
    {method === 'gacha2d' && <div className="pull-machine"><div className="pull-window">{Array.from({ length: 12 }, (_, i) => <span key={i} className={`mini-capsule cap-${i % 6}`} />)}</div><div className="pull-panel"><span>두근두근<br/>GACHA</span><button className={`pull-lever ${pulling ? 'pulled' : ''}`} aria-label="손잡이 당겨 뽑기" onPointerDown={event => { if (!drawing && picks.length) { event.currentTarget.setPointerCapture(event.pointerId); setPulling(true) } }} onPointerUp={releaseLever} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onDraw() } }}><i/></button><span className="pull-slot">{drawing ? '🟣' : '⌄'}</span></div><div className="pull-hint">손잡이를 아래로 당겨요 ↓</div></div>}
    {method === 'ticket' && <div className="ticket-tube"><div className="ticket-sticks">{Array.from({ length: 7 }, (_, i) => <button key={i} onClick={onDraw} aria-label="제비 한 장 뽑기" style={{ rotate: `${-26 + i * 8}deg` }}><span>?</span></button>)}</div><div className="ticket-rim"/><div className="ticket-cup"><span>✿</span><strong>제비통</strong></div><button className="shake-button" onClick={shuffle}>↝ 통 흔들기</button></div>}
    {method === 'garapon' && <div className="garapon-machine"><div className="garapon-stand"/><div className="garapon-drum"><div className="drum-window">{Array.from({ length: 9 }, (_, i) => <span key={i} className={`garapon-ball cap-${i % 6}`}/>)}</div></div><button className="garapon-handle" onClick={onDraw} aria-label="추첨기 손잡이 돌리기"><i/></button><div className="garapon-outlet">{drawing ? '🟡' : '○'}</div><span className="garapon-hint">손잡이를 돌려요!</span></div>}
    {method === 'ladder' && <Ladder picks={picks} pending={pending} drawing={drawing}/>}
    {method === 'running' && <RunningRace picks={picks} pending={pending} drawing={drawing}/>}
    {method === 'teams' && <TeamCrane picks={picks} plan={teamPlan} teams={teams} drawing={drawing}/>}
    {picks.length === 0 && <div className="empty-overlay"><div>📋</div><strong>뽑을 항목이 아직 없어요</strong><p>{needSetup}</p><button onClick={onSetup}>{setupLabel} →</button></div>}
    {winners.length > 0 && <div className="winner-overlay"><span className="winner-confetti">✦ ✧ ✦</span><small>축하해요! 뽑힌 주인공{winners.length > 1 ? '들은' : '은'}</small><div className={`stage-winners ${winners.length === 1 ? 'single' : ''}`}>{winners.map(pick => <div className="stage-winner" key={pick.key}><strong>{pick.label}</strong>{pick.detail && <span>{pick.detail}</span>}</div>)}</div></div>}
  </div>
}
