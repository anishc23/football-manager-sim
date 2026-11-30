import { useEffect, useRef, useState, type RefObject } from 'react'
import type { MatchEvent } from '../../api/types'
import { getFormation, mirrorSlot, type Slot } from '../../data/formations'

const W = 1000
const H = 640

interface Sprite {
  x: number
  y: number
  baseX: number
  baseY: number
  num: number
}

interface Sim {
  home: Sprite[]
  away: Sprite[]
  ball: { x: number; y: number }
  goalResetUntil: number
}

function buildSprites(slots: Slot[], mirror: boolean): Sprite[] {
  return slots.map((raw, i) => {
    const slot = mirror ? mirrorSlot(raw) : raw
    const x = slot.x * W
    const y = slot.y * H
    return { x, y, baseX: x, baseY: y, num: i + 1 }
  })
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function isLight(hex: string) {
  const h = hex.replace('#', '')
  if (h.length !== 6) return false
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}

export default function PitchField({
  events,
  minuteRef,
  homeFormation,
  awayFormation,
  homeColor,
  awayColor,
}: {
  events: MatchEvent[]
  minuteRef: RefObject<number>
  homeFormation: string
  awayFormation: string
  homeColor: string
  awayColor: string
}) {
  const homeRefs = useRef<(SVGGElement | null)[]>([])
  const awayRefs = useRef<(SVGGElement | null)[]>([])
  const ballRef = useRef<SVGGElement | null>(null)
  const simRef = useRef<Sim | null>(null)
  const lastGoalKeyRef = useRef<string | null>(null)
  const [goalFlash, setGoalFlash] = useState(false)

  // Positional events (those carrying x/y), sorted, computed once per event set.
  const posEvents = useRef<MatchEvent[]>([])
  useEffect(() => {
    posEvents.current = events
      .filter((e) => typeof e.x === 'number' && typeof e.y === 'number')
      .sort((a, b) => a.minute - b.minute)
  }, [events])

  // (Re)initialise sprite positions when either formation changes.
  useEffect(() => {
    simRef.current = {
      home: buildSprites(getFormation(homeFormation), false),
      away: buildSprites(getFormation(awayFormation), true),
      ball: { x: W / 2, y: H / 2 },
      goalResetUntil: 0,
    }
  }, [homeFormation, awayFormation])

  useEffect(() => {
    let raf = 0

    function frame(now: number) {
      const sim = simRef.current
      if (sim) {
        const minute = minuteRef.current ?? 0

        // Find the latest positional event that has been "reached".
        let current: MatchEvent | undefined
        for (const e of posEvents.current) {
          if (e.minute <= minute) current = e
          else break
        }

        // Goal celebration: reset ball to centre briefly and flash once.
        const lastGoal = [...posEvents.current]
          .reverse()
          .find((e) => e.type === 'goal' && e.minute <= minute)
        if (lastGoal) {
          const key = `${lastGoal.minute}-${lastGoal.possession_sequence_id ?? lastGoal.player}`
          if (key !== lastGoalKeyRef.current) {
            lastGoalKeyRef.current = key
            sim.goalResetUntil = now + 1600
            setGoalFlash(true)
            window.setTimeout(() => setGoalFlash(false), 1600)
          }
        }

        const celebrating = now < sim.goalResetUntil
        const onBall = (current?.on_ball_team ?? current?.team ?? 'home') as 'home' | 'away'

        const ballTargetX = celebrating || !current ? W / 2 : (current.x ?? 0.5) * W
        const ballTargetY = celebrating || !current ? H / 2 : (current.y ?? 0.5) * H
        sim.ball.x = lerp(sim.ball.x, ballTargetX, 0.09)
        sim.ball.y = lerp(sim.ball.y, ballTargetY, 0.09)

        const t = now / 1000
        moveTeam(sim.home, 'home', onBall === 'home', sim.ball, ballTargetX, ballTargetY, celebrating, t)
        moveTeam(sim.away, 'away', onBall === 'away', sim.ball, ballTargetX, ballTargetY, celebrating, t)

        writeTeam(homeRefs.current, sim.home)
        writeTeam(awayRefs.current, sim.away)
        if (ballRef.current) ballRef.current.setAttribute('transform', `translate(${sim.ball.x} ${sim.ball.y})`)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeColor, awayColor])

  const homeSlots = getFormation(homeFormation)
  const awaySlots = getFormation(awayFormation)
  const homeStroke = isLight(homeColor) ? '#333' : '#fff'
  const awayStroke = isLight(awayColor) ? '#333' : '#fff'
  const homeText = isLight(homeColor) ? '#000' : '#fff'
  const awayText = isLight(awayColor) ? '#000' : '#fff'

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }}>
        <defs>
          <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2f6b23" />
            <stop offset="100%" stopColor="#255a1b" />
          </linearGradient>
          <pattern id="crowd" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#10151c" />
            <circle cx="3" cy="3" r="1.3" fill="#2b3442" />
            <circle cx="8" cy="7" r="1.3" fill="#39434f" />
          </pattern>
        </defs>

        {/* Stadium crowd bands behind the goals */}
        <rect x="0" y="0" width={W} height="16" fill="url(#crowd)" />
        <rect x="0" y={H - 16} width={W} height="16" fill="url(#crowd)" />

        {/* Pitch + mowing stripes */}
        <rect x="0" y="16" width={W} height={H - 32} fill="url(#grass)" />
        {Array.from({ length: 10 }).map((_, i) =>
          i % 2 === 0 ? <rect key={i} x={(i * W) / 10} y="16" width={W / 10} height={H - 32} fill="#000" opacity="0.05" /> : null,
        )}

        {/* Markings */}
        <g stroke="rgba(255,255,255,0.75)" strokeWidth="2.5" fill="none">
          <rect x="24" y="34" width={W - 48} height={H - 68} />
          <line x1={W / 2} y1="34" x2={W / 2} y2={H - 34} />
          <circle cx={W / 2} cy={H / 2} r="72" />
          <circle cx={W / 2} cy={H / 2} r="4" fill="rgba(255,255,255,0.75)" />
          {/* left box */}
          <rect x="24" y={H / 2 - 120} width="150" height="240" />
          <rect x="24" y={H / 2 - 60} width="56" height="120" />
          {/* right box */}
          <rect x={W - 174} y={H / 2 - 120} width="150" height="240" />
          <rect x={W - 80} y={H / 2 - 60} width="56" height="120" />
        </g>
        {/* Goals */}
        <rect x="12" y={H / 2 - 46} width="12" height="92" fill="rgba(255,255,255,0.35)" />
        <rect x={W - 24} y={H / 2 - 46} width="12" height="92" fill="rgba(255,255,255,0.35)" />

        {/* Away sprites */}
        {awaySlots.map((_, i) => (
          <g key={`a${i}`} ref={(el) => { awayRefs.current[i] = el }} transform={`translate(${(1 - awaySlots[i].x) * W} ${(1 - awaySlots[i].y) * H})`}>
            <circle cx="0" cy="0" r="13" fill={awayColor} stroke={awayStroke} strokeWidth="2" />
            <text x="0" y="0" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="700" fill={awayText}>{i + 1}</text>
          </g>
        ))}
        {/* Home sprites */}
        {homeSlots.map((_, i) => (
          <g key={`h${i}`} ref={(el) => { homeRefs.current[i] = el }} transform={`translate(${homeSlots[i].x * W} ${homeSlots[i].y * H})`}>
            <circle cx="0" cy="0" r="13" fill={homeColor} stroke={homeStroke} strokeWidth="2" />
            <text x="0" y="0" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="700" fill={homeText}>{i + 1}</text>
          </g>
        ))}

        {/* Ball */}
        <g ref={ballRef} transform={`translate(${W / 2} ${H / 2})`}>
          <ellipse cx="1" cy="2" rx="7" ry="4" fill="rgba(0,0,0,0.25)" />
          <circle cx="0" cy="0" r="7" fill="#fff" stroke="#222" strokeWidth="1" />
          <circle cx="0" cy="0" r="2.2" fill="#222" />
        </g>
      </svg>

      {goalFlash && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(31,214,194,0.32)', borderRadius: 8, pointerEvents: 'none',
        }}>
          <span style={{ fontSize: '4rem', fontWeight: 900, color: '#fff', textShadow: '0 0 24px #000', fontFamily: 'var(--font-display)' }}>GOAL!</span>
        </div>
      )}
    </div>
  )
}

function moveTeam(
  team: Sprite[], side: 'home' | 'away', onBall: boolean,
  ball: { x: number; y: number }, ballTargetX: number, ballTargetY: number,
  celebrating: boolean, t: number,
) {
  // Whole-team slide toward the ball's end of the pitch (compression),
  // stronger for the team in possession.
  const compression = celebrating ? 0.1 : onBall ? 0.28 : 0.18
  // The on-ball outfielder nearest the ball becomes the carrier and tracks it.
  let carrierIdx = -1
  if (onBall && !celebrating) {
    let best = Infinity
    team.forEach((p, i) => {
      if (i === 0) return // never the keeper
      const d = Math.hypot(p.baseX - ballTargetX, p.baseY - ballTargetY)
      if (d < best) { best = d; carrierIdx = i }
    })
  }

  team.forEach((p, i) => {
    const jitterX = Math.sin(t * 1.3 + i) * 3
    const jitterY = Math.cos(t * 1.1 + i * 1.7) * 3

    if (i === 0) {
      // Keeper: hugs its own goal line, only shadows the ball's vertical line.
      const goalX = side === 'home' ? 46 : W - 46
      p.x = lerp(p.x, goalX, 0.06)
      p.y = lerp(p.y, lerp(H / 2, ball.y, 0.25) + jitterY * 0.4, 0.06)
      return
    }

    let targetX = p.baseX + (ball.x - W / 2) * compression + jitterX
    let targetY = p.baseY + (ball.y - H / 2) * 0.14 + jitterY

    if (i === carrierIdx) {
      targetX = lerp(targetX, ball.x, 0.7)
      targetY = lerp(targetY, ball.y, 0.7)
    }

    // Keep sprites on the grass.
    targetX = Math.max(34, Math.min(W - 34, targetX))
    targetY = Math.max(40, Math.min(H - 40, targetY))
    p.x = lerp(p.x, targetX, i === carrierIdx ? 0.12 : 0.05)
    p.y = lerp(p.y, targetY, i === carrierIdx ? 0.12 : 0.05)
  })
}

function writeTeam(refs: (SVGGElement | null)[], team: Sprite[]) {
  team.forEach((p, i) => {
    const el = refs[i]
    if (el) el.setAttribute('transform', `translate(${p.x} ${p.y})`)
  })
}
