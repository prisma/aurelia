const laurel = Array.from({ length: 8 }, (_, i) => {
  const a = i * 12 - 12
  return `<g transform="rotate(${a},80,26)"><path d="M72 61Q63 59 60 52Q68 54 72 61M71 62Q62 67 55 63Q64 60 71 62"/></g>`
}).join('')
const leftWing = `<path d="M79 24Q72 17 60 17L12 6Q15 12 26 15L58 24Q69 24 74 30L78 31Z"/>
<path d="M69 24 21 14Q25 21 42 23L65 28Z M62 28 30 22Q35 29 57 31Z M59 31 39 29Q44 34 55 35Z M57 35 48 35Q52 40 58 39Z"/>
<path d="M74 29Q66 22 49 22Q61 31 74 29M73 30 60 29Q57 41 50 45Q60 44 65 34Q64 41 59 46Q68 43 69 34Q68 42 64 46Q72 44 73 35L79 42Z"/>
<path d="m80 33-12 19 7-2 5-10v14l-4-3 4-11Z M77 36 69 40l-2 4 3-2 2 2-1-4 6-1Z"/>`
const eagle = `<svg viewBox="0 0 160 72" fill="currentColor" aria-hidden="true"><defs><linearGradient id="metal" x2=".1" y2="1"><stop stop-color="#ab7532"/><stop offset=".29" stop-color="#ffebb6"/><stop offset=".62" stop-color="#dea756"/><stop offset="1" stop-color="#99703b"/></linearGradient></defs><g fill="url(#metal)">
${leftWing}<g transform="translate(160,0) scale(-1,1)">${leftWing}</g>
<path d="M74 21Q77 13 71 13L68 15Q67 10 72 10Q79 6 83 11L85 18 90 24 86 37 80 45 74 37 70 23Z M79 39 77 53 83 53 81 39Z"/>
<path d="M83 65Q38 57 44 25Q36 54 83 66ZM77 65Q122 57 116 25Q124 54 77 66Z"/>
${laurel}<g transform="translate(160,0) scale(-1,1)">${laurel}</g><path d="m80 59 5 5-5 5-5-5Z"/></g></svg>`
const paths: Record<string, string> = {
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  next: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  eye: '<path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3.5"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.4 1.9c-1 1-1.9 1.2-1.9 3M12 17h.01"/>',
  muted: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM16 9l6 6m0-6-6 6"/>',
  sound: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  exit: '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  replay: '<path d="M4 10a8.4 8.4 0 1 1 .8 7M4 4v6h6"/>',
  skip: '<path d="m5 5 7 7-7 7m8-14 7 7-7 7"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  cross: '<path d="M6 6l12 12M18 6 6 18"/>',
  swords: '<path d="m4 20 4-4m-4-2 6 6M7 15 19 3l2 0v3L9 18M20 20l-4-4m4-2-6 6m0-6 3 2M9 12 3 6V3h3l6 6"/>',
  shield: '<path d="M4 5 12 2l8 3v6q0 7-8 11-8-4-8-11ZM12 3v18"/>',
  rally: '<path d="M4 22V3m0 1q5-3 9 0t8 0v10q-4 3-8 0t-9 0"/>',
  all: '<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5"/><rect x="7" y="7" width="10" height="10"/>',
  stop: '<path fill="currentColor" stroke="none" d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  focus: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5m10-10h-5M7 12H2"/>',
  bow: '<path d="M3 3q16 1 18 18L3 3Zm2 16L20 4m-5 0h5v5"/>',
  spear: '<path d="M3 21 15 9m-2-2 9-5-5 9-4-4ZM5 9l12 12M3 3l6 3-3 3Z"/>',
  horse: '<path d="m7 21 3-7-5 2-2-3 7-8-1-3q13 2 12 19H7Zm2-11 2-1"/>',
  helm: '<path fill="currentColor" stroke="none" d="M5 10C5 2 18 1 19 10l2 1-1 2-2-1-1 9-4-2 1-4 3-3-5 1-5-1 3 3 1 4-4 2-1-9-2 1-1-2Z"/><path d="M5 9Q3 2 14 2q6 0 7 6"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9Z"/>',
  flag: '<path d="M5 22V3h14l-3 5 3 5H5"/>',
  settings: '<path d="M3 6h18M3 12h18M3 18h18"/>',
}
export const icon = (id: string) =>
  id === 'eagle'
    ? eagle
    : `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[id]}</svg>`
export const kinds = ['swords', 'helm', 'spear', 'bow', 'horse']
export function slot(id: number, bot: boolean, me: boolean, color: string) {
  const active = id >= 0
  return `<span class="slot ${active ? 'filled' : ''} ${me ? 'mine' : ''}" style="--cloth:${color}">
    <svg viewBox="0 0 54 64" aria-hidden="true">
      <path d="M4 6H50V49L27 61 4 49Z" fill="${active ? 'var(--cloth)' : '#181611'}" stroke="${active ? '#dfb976' : '#726348'}" stroke-width="1.25"/>
      <path d="M7 8H47V47L27 57 7 47Z" fill="none" stroke="${active ? '#ffda94' : '#605440'}" stroke-opacity=".58" stroke-width=".8"/>
      <path d="M1 4H53" stroke="${active ? '#e2b771' : '#887351'}" stroke-linecap="round" stroke-width="3"/>
      ${active ? '' : '<path d="M27 22l6 7-6 7-6-7Z" fill="#776447"/>'}
    </svg>${active ? icon(bot ? 'cpu' : 'helm') : ''}</span>`
}
