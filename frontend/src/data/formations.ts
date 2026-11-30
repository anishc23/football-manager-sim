// Normalized base positions for outfield shape, expressed from the HOME team's
// perspective: the pitch runs left (x=0, home's own goal) to right (x=1, the
// goal home attacks). y runs 0 (top touchline) to 1 (bottom touchline).
//
// The away team reuses the same shape mirrored across the halfway line
// (x -> 1 - x), so it defends the right and attacks left. These 11 points per
// formation drive the sprite viewer's off-the-ball positioning; players then
// drift toward the live ball on top of this base shape.

export interface Slot {
  label: string
  x: number
  y: number
}

export const FORMATIONS: Record<string, Slot[]> = {
  '4-3-3': [
    { label: 'GK', x: 0.05, y: 0.5 },
    { label: 'LB', x: 0.2, y: 0.15 }, { label: 'CB', x: 0.18, y: 0.38 }, { label: 'CB', x: 0.18, y: 0.62 }, { label: 'RB', x: 0.2, y: 0.85 },
    { label: 'CM', x: 0.42, y: 0.3 }, { label: 'CM', x: 0.4, y: 0.5 }, { label: 'CM', x: 0.42, y: 0.7 },
    { label: 'LW', x: 0.66, y: 0.2 }, { label: 'ST', x: 0.72, y: 0.5 }, { label: 'RW', x: 0.66, y: 0.8 },
  ],
  '4-4-2': [
    { label: 'GK', x: 0.05, y: 0.5 },
    { label: 'LB', x: 0.2, y: 0.15 }, { label: 'CB', x: 0.18, y: 0.38 }, { label: 'CB', x: 0.18, y: 0.62 }, { label: 'RB', x: 0.2, y: 0.85 },
    { label: 'LM', x: 0.45, y: 0.15 }, { label: 'CM', x: 0.42, y: 0.4 }, { label: 'CM', x: 0.42, y: 0.6 }, { label: 'RM', x: 0.45, y: 0.85 },
    { label: 'ST', x: 0.7, y: 0.38 }, { label: 'ST', x: 0.7, y: 0.62 },
  ],
  '4-2-3-1': [
    { label: 'GK', x: 0.05, y: 0.5 },
    { label: 'LB', x: 0.2, y: 0.15 }, { label: 'CB', x: 0.18, y: 0.38 }, { label: 'CB', x: 0.18, y: 0.62 }, { label: 'RB', x: 0.2, y: 0.85 },
    { label: 'CDM', x: 0.38, y: 0.38 }, { label: 'CDM', x: 0.38, y: 0.62 },
    { label: 'LM', x: 0.58, y: 0.2 }, { label: 'CAM', x: 0.58, y: 0.5 }, { label: 'RM', x: 0.58, y: 0.8 },
    { label: 'ST', x: 0.74, y: 0.5 },
  ],
  '3-5-2': [
    { label: 'GK', x: 0.05, y: 0.5 },
    { label: 'CB', x: 0.18, y: 0.28 }, { label: 'CB', x: 0.16, y: 0.5 }, { label: 'CB', x: 0.18, y: 0.72 },
    { label: 'LM', x: 0.42, y: 0.12 }, { label: 'CM', x: 0.4, y: 0.35 }, { label: 'CM', x: 0.38, y: 0.5 }, { label: 'CM', x: 0.4, y: 0.65 }, { label: 'RM', x: 0.42, y: 0.88 },
    { label: 'ST', x: 0.7, y: 0.38 }, { label: 'ST', x: 0.7, y: 0.62 },
  ],
  '4-5-1': [
    { label: 'GK', x: 0.05, y: 0.5 },
    { label: 'LB', x: 0.2, y: 0.15 }, { label: 'CB', x: 0.18, y: 0.38 }, { label: 'CB', x: 0.18, y: 0.62 }, { label: 'RB', x: 0.2, y: 0.85 },
    { label: 'LM', x: 0.48, y: 0.12 }, { label: 'CM', x: 0.42, y: 0.35 }, { label: 'CM', x: 0.4, y: 0.5 }, { label: 'CM', x: 0.42, y: 0.65 }, { label: 'RM', x: 0.48, y: 0.88 },
    { label: 'ST', x: 0.74, y: 0.5 },
  ],
}

export function getFormation(name: string | undefined): Slot[] {
  return FORMATIONS[name ?? '4-3-3'] ?? FORMATIONS['4-3-3']
}

/** Mirror a home-perspective slot to away perspective (defends right, attacks left). */
export function mirrorSlot(slot: Slot): Slot {
  return { label: slot.label, x: 1 - slot.x, y: 1 - slot.y }
}
