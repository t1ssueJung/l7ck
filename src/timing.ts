import type { Method } from './App'

export const TEAM_READY_MS = 500
export const TEAM_STEP_MS = 300
export const TEAM_END_MS = 250
export const RUNNING_MS = 4200

export function drawDuration(method: Method, count = 1) {
  if (method === 'running') return RUNNING_MS
  if (method === 'teams') return TEAM_READY_MS + count * TEAM_STEP_MS + TEAM_END_MS
  if (method === 'ladder') return 2500
  return 1900
}
