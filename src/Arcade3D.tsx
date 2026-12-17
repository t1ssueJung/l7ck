import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Pick, TeamPlan, TeamResult } from './App'
import { RUNNING_MS, TEAM_READY_MS, TEAM_STEP_MS } from './timing'

type Props = {
  kind: 'running' | 'teams'
  picks: Pick[]
  pendingWinners: Pick[]
  plan: TeamPlan | null
  teams: TeamResult[]
  teamNames: string[]
  drawCount: number
  drawing: boolean
}

const shirts = [0x50cba1, 0xf1796c, 0x8f7bea, 0x39b8d5, 0xffba60, 0x668add, 0xdb83b9, 0x83c86d]
const podiumColors = [0xf1b8cf, 0xb9c9f5, 0xf5d88f, 0x9edecf, 0xd4bef8, 0xf2b99c]

function box(width: number, height: number, depth: number, color: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshStandardMaterial({ color, roughness: .9 }))
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function voxelPerson(color: number, index: number) {
  const group = new THREE.Group()
  const hair = [0x29253c, 0x58402e, 0x352f42, 0x523b46][index % 4]
  const skin = [0xf2c7a3, 0xe7ae89, 0xf6d4b2][index % 3]
  const torso = box(.68, .75, .36, color, 0, 1.12, 0)
  const head = box(.58, .58, .52, skin, 0, 1.86, 0)
  const hairCap = box(.62, .24, .56, hair, 0, 2.19, -.02)
  const leftArm = new THREE.Group()
  leftArm.position.set(-.44, 1.43, 0)
  leftArm.add(box(.2, .7, .25, skin, 0, -.35, 0))
  const rightArm = new THREE.Group()
  rightArm.position.set(.44, 1.43, 0)
  rightArm.add(box(.2, .7, .25, skin, 0, -.35, 0))
  const leftLeg = new THREE.Group()
  leftLeg.position.set(-.19, .76, 0)
  leftLeg.add(box(.25, .66, .27, 0x363b60, 0, -.33, 0))
  leftLeg.add(box(.28, .14, .4, 0x272b41, 0, -.67, -.06))
  const rightLeg = new THREE.Group()
  rightLeg.position.set(.19, .76, 0)
  rightLeg.add(box(.25, .66, .27, 0x363b60, 0, -.33, 0))
  rightLeg.add(box(.28, .14, .4, 0x272b41, 0, -.67, -.06))
  group.add(torso, head, hairCap, leftArm, rightArm, leftLeg, rightLeg)
  return { group, leftArm, rightArm, leftLeg, rightLeg }
}

function roundPlatform(radius: number, height: number, color: number, x: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 36), new THREE.MeshStandardMaterial({ color, roughness: .85 }))
  mesh.position.set(x, height / 2, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export default function Arcade3D({ kind, picks, pendingWinners, plan, teams, teamNames, drawCount, drawing }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const countdownRef = useRef<HTMLDivElement>(null)
  const teamCountRefs = useRef<HTMLSpanElement[]>([])
  const [fallback, setFallback] = useState(false)
  const signature = `${kind}:${picks.map(pick => pick.key).join('|')}:${pendingWinners.map(pick => pick.key).join('|')}:${teamNames.join('|')}:${plan?.entries.map(entry => entry.key).join('|') || ''}:${plan?.groups.join('|') || ''}:${drawing}`

  useEffect(() => {
    const mount = host.current
    if (!mount) return
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }) }
    catch { setFallback(true); return }
    setFallback(false)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(kind === 'running' ? 0x91c9ee : 0x101c30)
    if (kind === 'running') scene.fog = new THREE.Fog(0x91c9ee, 24, 75)
    const camera = new THREE.PerspectiveCamera(kind === 'running' ? 56 : 52, 1, .1, 130)
    scene.add(new THREE.HemisphereLight(kind === 'running' ? 0xffffff : 0xb1c9ec, kind === 'running' ? 0x7abe75 : 0x243452, kind === 'running' ? 2.2 : 2.8))
    const sun = new THREE.DirectionalLight(0xffffff, kind === 'running' ? 2 : 2.7)
    sun.position.set(-5, 14, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = -25
    sun.shadow.camera.right = 25
    sun.shadow.camera.top = 25
    sun.shadow.camera.bottom = -25
    scene.add(sun)
    const labels: { element: HTMLDivElement; object: THREE.Object3D; offset: number }[] = []
    const makeLabel = (value: string, object: THREE.Object3D, offset = 2.7) => {
      const element = document.createElement('div')
      element.className = 'arcade-3d-label'
      element.textContent = value
      mount.appendChild(element)
      labels.push({ element, object, offset })
    }
    let update: (time: number) => void = () => undefined

    if (kind === 'running') {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0x68df70, roughness: 1 }))
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      scene.add(ground)
      const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 90), new THREE.MeshStandardMaterial({ color: 0xf6a45b, roughness: 1 }))
      road.rotation.x = -Math.PI / 2
      road.position.set(0, .025, -31)
      road.receiveShadow = true
      scene.add(road)
      for (const x of [-6.95, 6.95]) {
        const edge = box(.15, .07, 90, 0xffffff, x, .07, -31)
        scene.add(edge)
      }
      for (let i = 0; i < 22; i++) {
        const z = 5 - i * 3.4
        for (const side of [-1, 1]) {
          const x = side * (9 + i % 3 * 2)
          const trunk = box(.3, 1.6, .3, 0x745337, x, .8, z)
          const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.8, 5), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x177a45 : 0x24693e, flatShading: true }))
          crown.position.set(x, 2.7, z)
          crown.castShadow = true
          scene.add(trunk, crown)
        }
      }
      scene.add(box(15.5, .18, .25, 0x5073ef, 0, 3.35, -19))
      scene.add(box(15.5, .16, .27, 0xffffff, 0, 3.18, -19))
      for (const x of [-7.3, 7.3]) scene.add(box(.2, 3.45, .2, 0xaab6c7, x, 1.72, -19))
      const shown = picks.slice(0, Math.max(10, Math.min(pendingWinners.length, 15)))
      for (const selected of pendingWinners) {
        if (shown.some(pick => pick.key === selected.key)) continue
        let replace = -1
        for (let i = shown.length - 1; i >= 0; i--) if (!pendingWinners.some(winner => winner.key === shown[i].key)) { replace = i; break }
        if (replace >= 0) shown[replace] = selected
      }
      const people = shown.map((pick, i) => {
        const person = voxelPerson(shirts[i % shirts.length], i)
        const x = (i - (shown.length - 1) / 2) * Math.min(1.3, 11 / Math.max(1, shown.length - 1))
        person.group.position.set(x, 0, 4 + (i % 2) * .4)
        scene.add(person.group)
        makeLabel(pick.label, person.group)
        return { ...person, pick, x, i }
      })
      camera.position.set(0, 6, 14)
      camera.lookAt(0, 1.4, -9)
      update = time => {
        const t = drawing ? Math.max(0, Math.min(1, (time - 1050) / (RUNNING_MS - 1250))) : 0
        people.forEach(person => {
          const rank = pendingWinners.findIndex(pick => pick.key === person.pick.key)
          const wiggle = Math.sin(t * 20 + person.i * 1.8) * .15
          person.group.position.set(person.x + wiggle, Math.abs(Math.sin(time * .01 + person.i)) * (drawing ? .08 : 0), 4 - t * (rank >= 0 ? 23 - rank * .6 : 19 + person.i % 3 * .4) + wiggle)
          const stride = drawing ? Math.sin(time * .019 + person.i) * .7 : 0
          person.leftLeg.rotation.x = stride
          person.rightLeg.rotation.x = -stride
          person.leftArm.rotation.x = -stride
          person.rightArm.rotation.x = stride
        })
        camera.position.z = 14 - t * 4
        camera.lookAt(0, 1.2, -9 - t * 4)
      }
    } else {
      camera.position.set(0, 10, 14)
      camera.lookAt(0, .2, 0)
      const floor = roundPlatform(8.7, .6, 0x526b91, 0, 0)
      scene.add(floor, roundPlatform(3.1, .69, 0x91c6d3, 0, 0))
      for (let i = 0; i < 28; i++) {
        const angle = i / 28 * Math.PI * 2
        const light = new THREE.Mesh(new THREE.SphereGeometry(.065, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf2ce75 : 0xc9deee }))
        light.position.set(Math.cos(angle) * 8.35, .35, Math.sin(angle) * 8.35)
        scene.add(light)
      }
      const names = plan?.names || teamNames
      const destinations = names.map((_, i) => {
        const angle = i / Math.max(1, names.length) * Math.PI * 2 + Math.PI / 2
        const x = Math.cos(angle) * 6.2
        const z = Math.sin(angle) * 6.2
        scene.add(roundPlatform(1.55, .77, podiumColors[i % podiumColors.length], x, z))
        const pillar = box(.25, 3.1, .25, 0x17263e, x * 1.18, 1.55, z * 1.18)
        const start = new THREE.Vector3(x * 1.18, 3.25, z * 1.18)
        const end = new THREE.Vector3(x * .22, 3.25, z * .22)
        const beam = box(start.distanceTo(end), .17, .22, 0x8fa7b4, (start.x + end.x) / 2, 3.25, (start.z + end.z) / 2)
        beam.rotation.y = -Math.atan2(end.z - start.z, end.x - start.x)
        const cap = box(.68, .46, .68, podiumColors[i % podiumColors.length], start.x, 3.38, start.z)
        scene.add(pillar, beam, cap)
        return new THREE.Vector3(x, .78, z)
      })
      const entries = plan?.entries || picks.slice(0, 12)
      const people = entries.map((pick, i) => {
        const person = voxelPerson(shirts[i % shirts.length], i)
        person.group.scale.setScalar(.63)
        scene.add(person.group)
        makeLabel(pick.label, person.group, 1.9)
        const angle = (i % 12) / Math.max(1, Math.min(entries.length, 12)) * Math.PI * 2
        return { ...person, pick, start: new THREE.Vector3(Math.cos(angle) * 2, .72, Math.sin(angle) * 2) }
      })
      const claw = new THREE.Group()
      const motor = box(.6, .35, .5, 0x95d8ca, 0, 0, 0)
      const rope = box(.07, 2.2, .07, 0x9fb3c6, 0, -1.25, 0)
      const leftGrip = box(.12, .65, .12, 0xd8e3ec, -.22, -2.6, 0)
      const rightGrip = box(.12, .65, .12, 0xd8e3ec, .22, -2.6, 0)
      claw.add(motor, rope, leftGrip, rightGrip)
      claw.position.set(0, 6, 0)
      scene.add(claw)
      const assigned = plan?.groups || []
      update = time => {
        const index = drawing && plan && time >= TEAM_READY_MS ? Math.min(entries.length, Math.floor((time - TEAM_READY_MS) / TEAM_STEP_MS)) : -1
        const phase = drawing && plan && time >= TEAM_READY_MS ? ((time - TEAM_READY_MS) % TEAM_STEP_MS) / TEAM_STEP_MS : 0
        people.forEach((person, i) => {
          const start = person.start
          const target = destinations[assigned[i] % Math.max(1, destinations.length)] || start
          person.group.visible = !drawing || !plan || i < index || i < Math.max(0, index) + 12
          if (plan && (!drawing || i < index)) person.group.position.copy(target).add(new THREE.Vector3((i % 3 - 1) * .45, 0, (Math.floor(i / 3) % 3 - 1) * .4))
          else if (drawing && plan && i === index) {
            const move = Math.max(0, Math.min(1, (phase - .25) / .7))
            person.group.position.lerpVectors(start, target, move)
            person.group.position.y += Math.sin(move * Math.PI) * 2.2
          } else person.group.position.copy(start)
          person.group.rotation.y = Math.sin(time * .001 + i) * .15
        })
        if (index >= 0 && people[index]) {
          const person = people[index]
          const target = destinations[assigned[index] % Math.max(1, destinations.length)] || person.start
          const move = Math.max(0, Math.min(1, (phase - .25) / .7))
          claw.position.lerpVectors(person.start, target, move)
          claw.position.y = 5.3 - Math.sin(move * Math.PI) * .9
        } else claw.position.set(0, 6 + Math.sin(time * .002) * .2, 0)
      }
    }

    const resize = () => {
      const width = Math.max(1, mount.clientWidth)
      const height = Math.max(1, mount.clientHeight)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.fov = width / height < .8 ? kind === 'running' ? 76 : 79 : kind === 'running' ? 56 : 52
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()
    const origin = performance.now()
    let frame = 0
    const point = new THREE.Vector3()
    const animate = (now: number) => {
      const time = now - origin
      if (countdownRef.current) {
        const countdownMs = kind === 'running' ? 1050 : TEAM_READY_MS
        countdownRef.current.style.display = drawing && time < countdownMs ? 'grid' : 'none'
        countdownRef.current.textContent = kind === 'running' ? String(3 - Math.floor(time / 350)) : time < TEAM_READY_MS / 2 ? '2' : '1'
      }
      update(time)
      if (kind === 'teams' && plan) {
        const completed = drawing ? Math.max(0, Math.min(plan.entries.length, Math.floor((time - TEAM_READY_MS) / TEAM_STEP_MS))) : plan.entries.length
        if (progressRef.current) progressRef.current.textContent = `${completed} / ${plan.entries.length}명 추첨`
        teamCountRefs.current.forEach((element, i) => { if (element) element.textContent = `${plan.groups.slice(0, completed).filter(group => group === i).length} / ${plan.groups.filter(group => group === i).length}명` })
      }
      renderer.render(scene, camera)
      labels.forEach(({ element, object, offset }) => {
        object.getWorldPosition(point)
        point.y += offset
        point.project(camera)
        element.style.left = `${(point.x * .5 + .5) * mount.clientWidth}px`
        element.style.top = `${(-point.y * .5 + .5) * mount.clientHeight}px`
        element.style.display = object.visible && point.z < 1 && point.z > -1 ? '' : 'none'
      })
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      labels.forEach(({ element }) => element.remove())
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach(material => material.dispose())
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [signature])

  const names = plan?.names || teamNames
  return <div className={`arcade-3d arcade-3d-${kind}`} ref={host} role="img" aria-label={kind === 'running' ? '입체 캐릭터가 초록 지형의 경주로를 달리는 화면' : '입체 원형 무대에서 기계팔이 캐릭터를 팀으로 옮기는 화면'}>{fallback && <div className="arcade-fallback">이 브라우저에서 입체 화면을 표시할 수 없어요.</div>}<div className="arcade-3d-hud"><strong>{kind === 'running' ? '🏆 당첨 현황' : 'THE CLAW · TEAM DRAW'}</strong><span>{kind === 'running' ? `0 / ${drawCount}명` : drawing ? '기계팔이 친구를 옮기는 중!' : '누가 우리 팀이 될까요?'}</span></div><div className="arcade-countdown" ref={countdownRef} style={{ display: 'none' }} aria-live="polite"/>{kind === 'teams' && <><div className="arcade-team-progress" ref={progressRef}>{drawing && plan ? `0 / ${plan.entries.length}명 추첨` : `${teams.reduce((sum, team) => sum + team.members.length, 0)} / ${drawCount}명 추첨`}</div><div className="arcade-team-labels">{names.map((name, i) => <div className="arcade-team-card" key={i} style={{ borderColor: `#${podiumColors[i % podiumColors.length].toString(16)}` }}><strong>{name}</strong><span ref={el => { if (el) teamCountRefs.current[i] = el }}>{teams[i]?.members.length || 0} / {plan ? plan.groups.filter(group => group === i).length : Math.floor(drawCount / names.length) + (i < drawCount % names.length ? 1 : 0)}명</span></div>)}</div></>}</div>
}
