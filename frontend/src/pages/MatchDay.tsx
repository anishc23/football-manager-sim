import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import PitchField from '../components/match/PitchField'
import Scoreboard from '../components/match/Scoreboard'
import EventFeed from '../components/match/EventFeed'
import StatComparison from '../components/StatComparison'
import { matchesApi } from '../api/matches'
import { fixturesApi } from '../api/fixtures'
import { tacticsApi } from '../api/tactics'
import { clubsApi } from '../api/clubs'
import { getKitColors } from '../data/teamColors'
import type { Fixture, MatchEvent } from '../api/types'

const MS_PER_MINUTE = 800 // real time per simulated match-minute

function colorDistance(a: string, b: string): number {
  const pa = a.replace('#', ''), pb = b.replace('#', '')
  if (pa.length !== 6 || pb.length !== 6) return 999
  const r = parseInt(pa.slice(0, 2), 16) - parseInt(pb.slice(0, 2), 16)
  const g = parseInt(pa.slice(2, 4), 16) - parseInt(pb.slice(2, 4), 16)
  const bl = parseInt(pa.slice(4, 6), 16) - parseInt(pb.slice(4, 6), 16)
  return Math.sqrt(r * r + g * g + bl * bl)
}

function resolveKits(homeName: string, awayName: string): { home: string; away: string } {
  const home = getKitColors(homeName).home
  const awayKits = getKitColors(awayName)
  let away = colorDistance(home, awayKits.home) < 100 ? awayKits.away : awayKits.home
  if (home.toUpperCase() === '#FFFFFF' && away.toUpperCase() === '#FFFFFF') away = awayKits.away
  return { home, away }
}

export default function MatchDay() {
  const { fixtureId } = useParams()
  const navigate = useNavigate()
  const id = Number(fixtureId)

  const [fixture, setFixture] = useState<Fixture | null>(null)
  const [events, setEvents] = useState<MatchEvent[]>([])
  const [displayMinute, setDisplayMinute] = useState(0)
  const [finished, setFinished] = useState(false)
  const minuteRef = useRef(0)
  const startedRef = useRef(false)
  const runningRef = useRef(false)

  const { data: homeTactics } = useQuery({
    queryKey: ['tactics', fixture?.home.club_id],
    queryFn: () => tacticsApi.get(fixture!.home.club_id),
    enabled: !!fixture,
  })
  const { data: awayTactics } = useQuery({
    queryKey: ['tactics', fixture?.away.club_id],
    queryFn: () => tacticsApi.get(fixture!.away.club_id),
    enabled: !!fixture,
  })
  const { data: homeClub } = useQuery({
    queryKey: ['club', fixture?.home.club_id],
    queryFn: () => clubsApi.get(fixture!.home.club_id),
    enabled: !!fixture,
  })

  // Fetch fixture + start/replay the match once.
  useEffect(() => {
    if (!id || startedRef.current) return
    startedRef.current = true
    ;(async () => {
      const fx = await fixturesApi.get(id)
      setFixture(fx)

      if (fx.played) {
        const live = await matchesApi.live(id).catch(() => null)
        if (live) setEvents(live.events)
        minuteRef.current = 90
        setDisplayMinute(90)
        setFinished(true)
        return
      }

      try {
        await matchesApi.start(id)
      } catch {
        // Already started elsewhere — fall through to fetching the feed.
      }
      const live = await matchesApi.live(id)
      setEvents(live.events)
      runningRef.current = true
    })()
  }, [id])

  // Single fractional-minute clock, advanced by real elapsed time.
  useEffect(() => {
    if (!runningRef.current || finished) return
    let raf = 0
    let last = performance.now()
    function tick(now: number) {
      const delta = now - last
      last = now
      minuteRef.current = Math.min(90, minuteRef.current + delta / MS_PER_MINUTE)
      const floored = Math.floor(minuteRef.current)
      setDisplayMinute((prev) => (prev !== floored ? floored : prev))
      if (minuteRef.current >= 90) {
        runningRef.current = false
        setFinished(true)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [events, finished])

  // Finalise once the whistle blows.
  useEffect(() => {
    if (!finished || fixture?.played) return
    matchesApi.finish(id).then((result) => setFixture(result.fixture)).catch(() => {})
  }, [finished, fixture, id])

  if (!fixture) return null

  const homeName = fixture.home.name ?? 'Home'
  const awayName = fixture.away.name ?? 'Away'
  const kits = resolveKits(homeName, awayName)

  let homeScore: number
  let awayScore: number
  if (fixture.played && fixture.home.score != null && fixture.away.score != null) {
    homeScore = fixture.home.score
    awayScore = fixture.away.score
  } else {
    const visible = events.filter((e) => e.minute <= displayMinute)
    homeScore = visible.filter((e) => e.type === 'goal' && e.team === 'home').length
    awayScore = visible.filter((e) => e.type === 'goal' && e.team === 'away').length
  }

  const stats = fixture.stats

  return (
    <>
      <PageHeader title="Live Match" />
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 340 }}>
          <Scoreboard
            league={homeClub?.league ?? 'Premier League'}
            homeName={homeName}
            awayName={awayName}
            homeScore={homeScore}
            awayScore={awayScore}
            minute={displayMinute}
            finished={finished}
          />
          <div className="card" style={{ padding: 10 }}>
            <PitchField
              events={events}
              minuteRef={minuteRef}
              homeFormation={homeTactics?.formation ?? '4-3-3'}
              awayFormation={awayTactics?.formation ?? '4-3-3'}
              homeColor={kits.home}
              awayColor={kits.away}
            />
          </div>

          {stats && (
            <div className="card" style={{ marginTop: 16 }}>
              <StatComparison stats={stats} />
            </div>
          )}

          {finished && (
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 16 }} onClick={() => navigate('/')}>
              Return to Dashboard
            </button>
          )}
        </div>

        <EventFeed events={events} minute={displayMinute} />
      </div>
    </>
  )
}
