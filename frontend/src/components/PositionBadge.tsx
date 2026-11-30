const GROUP: Record<string, string> = {
  GK: 'GK',
  CB: 'DEF', RB: 'DEF', LB: 'DEF', RWB: 'DEF', LWB: 'DEF',
  CDM: 'MID', CM: 'MID', CAM: 'MID',
  LW: 'ATT', RW: 'ATT', ST: 'ATT', CF: 'ATT',
}

export default function PositionBadge({ position }: { position: string }) {
  const group = GROUP[position] ?? 'MID'
  return <span className={`pos-badge pos-${group}`}>{position}</span>
}
