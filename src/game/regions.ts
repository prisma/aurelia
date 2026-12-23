// The same list drives service selection at deploy time and display in the lobby.
export const REGIONS = {
  'us-east-1': 'US East',
  'us-west-1': 'US West',
  'eu-central-1': 'Frankfurt',
  'ap-northeast-1': 'Tokyo',
  'ap-southeast-1': 'Singapore',
} as const

export type Region = keyof typeof REGIONS
export const regionIds = Object.keys(REGIONS) as Region[]
export const regionName = (id: Region | 'local') => (id === 'local' ? 'Local' : REGIONS[id])
export type LobbyStatus = {
  region: string
  stage: 'waiting' | 'countdown' | 'battle' | 'result'
  waiting: number
  players: number
  computers: number
  capacity: number
  spectators: number
  countdown: number | null
  elapsed: number | null
}
export type RegionRow = { id: Region | 'local'; url: string; status: LobbyStatus | null }
export type Directory = { region: string; regions: RegionRow[] }
