import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type PointerEvent } from 'react'
import type { LadderMode, Method, Pick, TeamPlan, TeamResult } from './App'
import { drawDuration } from './timing'
const Arcade3D = lazy(() => import('./Arcade3D'))

type Props = {
  method: Method
  picks: Pick[]
  drawing: boolean
  winners: Pick[]
  pending: Pick | null
  pendingWinners: Pick[]
  teams: TeamResult[]
  teamPlan: TeamPlan | null
  teamNames: string[]
  drawCount: number
  ladderMode: LadderMode
  needSetup: string
  onDraw: () => void
  onShuffle: () => void
  onSetup: () => void
  setupLabel: string
}
const actionText: Record<string, [string, string, string]> = {
  gacha: ['캡슐을 준비해요', '캡슐이 빙글빙글 섞여요', '행운의 캡슐이 나와요!'],
  gacha2d: ['손잡이를 당겨요', '캡슐이 통 안에서 굴러요', '캡슐이 톡 떨어져요!'],
  ticket: ['제비를 준비해요', '제비들이 서로 섞여요', '한 장을 쏙 뽑아요!'],
  garapon: ['추첨기를 돌려요', '공들이 통 안에서 굴러요', '당첨 공이 나와요!'],
  ladder: ['출발점을 확인해요', '선을 따라 내려가요', '도착점에 닿았어요!'],
}
const gachaCapsules = [
  { x: 8, y: 103, turn: -28 }, { x: 37, y: 98, turn: 43 }, { x: 72, y: 106, turn: -53 }, { x: 104, y: 97, turn: 19 },
  { x: 12, y: 72, turn: 31 }, { x: 51, y: 76, turn: -17 }, { x: 91, y: 69, turn: 57 },
  { x: 25, y: 46, turn: -61 }, { x: 65, y: 43, turn: 24 }, { x: 104, y: 43, turn: -29 },
  { x: 39, y: 16, turn: 53 }, { x: 82, y: 20, turn: -13 },
]
const miniCapsules = [
  { x: 4, y: 72, turn: 38 }, { x: 31, y: 65, turn: -26 }, { x: 57, y: 75, turn: 66 }, { x: 82, y: 61, turn: -41 }, { x: 106, y: 75, turn: 19 }, { x: 130, y: 65, turn: -32 },
  { x: 14, y: 47, turn: -57 }, { x: 43, y: 52, turn: 33 }, { x: 72, y: 36, turn: -18 }, { x: 98, y: 46, turn: 54 }, { x: 120, y: 38, turn: -45 },
  { x: 58, y: 15, turn: 31 },
]
const drumBalls = [
  { x: 10, y: 60, dx: 17, dy: -22, speed: 410 },
  { x: 36, y: 69, dx: -18, dy: -29, speed: 520 },
  { x: 65, y: 61, dx: -16, dy: -24, speed: 465 },
  { x: 17, y: 38, dx: 21, dy: 19, speed: 585 },
  { x: 44, y: 45, dx: -19, dy: -26, speed: 440 },
  { x: 72, y: 38, dx: -23, dy: 18, speed: 545 },
  { x: 26, y: 17, dx: 21, dy: 25, speed: 490 },
  { x: 55, y: 17, dx: -16, dy: 28, speed: 565 },
  { x: 45, y: 64, dx: 18, dy: -31, speed: 475 },
]
const stickMix = [
  { x: -19, x2: 13, y: -15, y2: 8, turn: -13 },
  { x: 16, x2: -13, y: -23, y2: 11, turn: 11 },
  { x: -14, x2: 18, y: -18, y2: 7, turn: -9 },
  { x: 20, x2: -17, y: -28, y2: 9, turn: 14 },
  { x: -18, x2: 13, y: -20, y2: 12, turn: -12 },
  { x: 14, x2: -19, y: -25, y2: 7, turn: 10 },
  { x: -13, x2: 17, y: -17, y2: 10, turn: -11 },
]
const randomIndex = (length: number) => { const bytes = new Uint32Array(1); crypto.getRandomValues(bytes); return bytes[0] % length }
const chooseDisplay = (picks: Pick[], pending: Pick | null, count: number) => {
  const shown = picks.slice(0, count)
  if (pending && !shown.some(p => p.key === pending.key)) shown[shown.length - 1] = pending
  return shown
}
function Ladder({ picks, pending, drawing, mode }: { picks: Pick[]; pending: Pick | null; drawing: boolean; mode: LadderMode }) {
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
    {board.shown.map((pick, i) => <g key={pick.key}><text x={board.x(i)} y="22" textAnchor="middle" className="ladder-label">{pick.label.length > 6 ? pick.label.slice(0, 6) + '…' : pick.label}</text><line x1={board.x(i)} y1="37" x2={board.x(i)} y2="199" className="ladder-rail"/><text x={board.x(i)} y="222" textAnchor="middle" className={pending && board.finish === i ? 'ladder-goal active' : 'ladder-goal'}>{pending && board.finish === i ? mode === 'penalty' ? '★ 벌칙' : mode === 'order' ? '★ 1번' : '★ 당첨' : '✿'}</text></g>)}
    {board.rungs.map((rung, i) => <line key={i} x1={board.x(rung.lane)} x2={board.x(rung.lane + 1)} y1={rung.y} y2={rung.y} className="ladder-rung"/>)}
    {pending && <polyline points={board.points} className={`ladder-path ${drawing ? 'tracing' : ''}`}/>}
  </svg></div>
}
export default function GameStage({ method, picks, drawing, winners, pending, pendingWinners, teams, teamPlan, teamNames, drawCount, ladderMode, needSetup, onDraw, onShuffle, onSetup, setupLabel }: Props) {
  const [shuffling, setShuffling] = useState(false)
  const [pulling, setPulling] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!drawing) { setElapsed(0); return }
    const started = performance.now()
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 60)
    return () => window.clearInterval(timer)
  }, [drawing])
  const progress = Math.min(1, elapsed / drawDuration(method, pendingWinners.length || teamPlan?.entries.length || 1))
  const phase = progress < .12 ? 0 : progress < .62 ? 1 : 2
  const mechanical = method !== 'running' && method !== 'teams'
  const shuffle = () => { if (drawing || !picks.length) return; onShuffle(); setShuffling(true); window.setTimeout(() => setShuffling(false), method === 'ticket' ? 1300 : 650) }
  const releaseLever = (event: PointerEvent<HTMLButtonElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); if (pulling) { setPulling(false); onDraw() } }
  return <div className={`game-stage game-${method} ${drawing ? `drawing phase-${phase}` : ''} ${shuffling ? 'shuffling' : ''}`}>
    {drawing && mechanical && <div className="draw-theater" role="status" aria-live="polite"><span className="draw-theater-light"/><strong>{actionText[method]?.[phase] || '두근두근 뽑는 중이에요'}</strong><div className="draw-theater-meter"><i style={{ width: `${progress * 100}%` }}/></div></div>}
    {drawing && mechanical && <div className="draw-sparkles" aria-hidden="true">✦ <span>✧</span> ✦ <span>✧</span> ✦</div>}
    {method === 'gacha' && <><div className="gacha-machine"><div className="gacha-top"><span className="machine-shine"/>{gachaCapsules.map((position, i) => <button key={i} type="button" disabled={drawing} aria-label="캡슐 뽑기" className={`capsule cap-${i % 6}`} style={{ left: position.x, top: position.y, rotate: `${position.turn}deg`, '--rattle-x': `${i % 2 ? -23 : 20}px`, '--rattle-y': `${(i % 3 - 1) * 16 + 7}px`, animationDelay: `${-i * 67}ms` } as CSSProperties} onClick={onDraw}/>)}</div><div className="gacha-body"><span className="machine-brand">LUCKY</span><button className="gacha-knob" disabled={drawing} onClick={onDraw} aria-label="가챠 손잡이 돌리기"><i/></button><span className="gacha-chute">✦</span></div><span className="machine-prize" aria-hidden="true"/></div><button className="gacha-shuffle" disabled={drawing} onClick={shuffle}>↝ 캡슐 섞기</button></>}
    {method === 'gacha2d' && <div className="pull-machine"><div className="pull-window">{miniCapsules.map((position, i) => <span key={i} className={`mini-capsule cap-${i % 6}`} style={{ left: position.x, top: position.y, rotate: `${position.turn}deg`, '--rattle-x': `${i % 2 ? -16 : 18}px`, '--rattle-y': `${(i % 3 - 1) * 12 + 5}px`, animationDelay: `${-i * 59}ms` } as CSSProperties} />)}</div><div className="pull-panel"><span>두근두근<br/>GACHA</span><button className={`pull-lever ${pulling ? 'pulled' : ''}`} disabled={drawing} aria-label="손잡이 당겨 뽑기" onPointerDown={event => { if (!drawing && picks.length) { event.currentTarget.setPointerCapture(event.pointerId); setPulling(true) } }} onPointerUp={releaseLever} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onDraw() } }}><i/></button><span className="pull-slot">⌄</span></div><span className="pull-prize" aria-hidden="true"/><div className="pull-hint">손잡이를 아래로 당겨요 ↓</div></div>}
    {method === 'ticket' && <div className="ticket-tube"><div className="ticket-cup-back"/><div className="ticket-rim"/><div className="ticket-sticks">{stickMix.map((motion, i) => <button key={i} disabled={drawing} onClick={onDraw} aria-label="제비 한 장 뽑기" style={{ rotate: `${-26 + i * 8}deg`, '--mix-x': `${motion.x}px`, '--mix-x2': `${motion.x2}px`, '--mix-y': `${motion.y}px`, '--mix-y2': `${motion.y2}px`, '--mix-turn': `${motion.turn}deg`, '--mix-turn2': `${-motion.turn * .8}deg`, animationDelay: `${-i * 97}ms`, animationDuration: `${620 + i % 3 * 130}ms` } as CSSProperties}><span>?</span></button>)}</div><div className="ticket-rim-front"/><div className="ticket-cup"><span>✿</span><strong>제비통</strong></div><span className="ticket-pulled" aria-hidden="true">?</span><button className="shake-button" disabled={drawing} onClick={shuffle}>↝ 제비 섞기</button></div>}
    {method === 'garapon' && <div className="garapon-machine"><div className="garapon-stand"/><div className="garapon-drum"><div className="drum-window">{drumBalls.map((ball, i) => <span key={i} className={`garapon-ball cap-${i % 6}`} style={{ left: ball.x, top: ball.y, '--roll-x': `${ball.dx}px`, '--roll-y': `${ball.dy}px`, '--roll-speed': `${ball.speed}ms`, '--roll-delay': `${-i * 73}ms` } as CSSProperties}/>)}</div></div><button className="garapon-handle" disabled={drawing} onClick={onDraw} aria-label="추첨기 손잡이 돌리기"><i/></button><div className="garapon-outlet">○</div><span className="garapon-prize" aria-hidden="true"/><span className="garapon-hint">손잡이를 돌려요!</span></div>}
    {method === 'ladder' && <Ladder picks={picks} pending={pending} drawing={drawing} mode={ladderMode}/>}
    {method === 'running' && <Suspense fallback={<div className="arcade-loading">달리기 화면 준비 중…</div>}><Arcade3D kind="running" picks={picks} pendingWinners={pendingWinners} plan={teamPlan} teams={teams} teamNames={teamNames} drawCount={drawCount} drawing={drawing}/></Suspense>}
    {method === 'teams' && <Suspense fallback={<div className="arcade-loading">팀 배정 화면 준비 중…</div>}><Arcade3D kind="teams" picks={picks} pendingWinners={pendingWinners} plan={teamPlan} teams={teams} teamNames={teamNames} drawCount={drawCount} drawing={drawing}/></Suspense>}
    {picks.length === 0 && <div className="empty-overlay"><div>📋</div><strong>뽑을 항목이 아직 없어요</strong><p>{needSetup}</p><button onClick={onSetup}>{setupLabel} →</button></div>}
    {winners.length > 0 && <div className="winner-overlay"><span className="winner-confetti">✦ ✧ ✦</span><small>{method === 'ladder' ? ladderMode === 'order' ? '정해진 순서' : ladderMode === 'penalty' ? '뽑힌 벌칙자' : '뽑힌 당첨자' : `뽑힌 주인공${winners.length > 1 ? '들은' : '은'}`}</small><div className={`stage-winners ${winners.length === 1 ? 'single' : ''}`}>{winners.map((pick, i) => <div className="stage-winner" key={pick.key}>{method === 'ladder' && ladderMode === 'order' && <small>{i + 1}번째</small>}<strong>{pick.label}</strong>{pick.detail && <span>{pick.detail}</span>}</div>)}</div></div>}
  </div>
}
