/** Same values as the colours in art.css, needed here because SVG data images cannot read CSS variables. */
export const C = {
  ink: '#1D2741',
  inkSoft: '#434A63',
  plaster: '#EFE5CF',
  plasterHi: '#FAF4E6',
  plasterLo: '#D9CAAB',
  sea: '#1F3158',
  seaD: '#172646',
  seaL: '#346399',
  sky: '#9FB0C6',
  ochre: '#D99A25',
  ochreD: '#8A5A12',
  sin: '#97191F',
  skin: '#CF8C5C',
  skinD: '#B87343',
  leaf: '#446B3A',
  leafL: '#5F8B52',
  hair: '#33222A',
  felt: '#A8222A',
  cream: '#FFF6E4',
} as const

/** One colour of thread: dark, middle and light strands. */
export type Thread = readonly [string, string, string]
export const T = {
  red: ['#94191F', '#B3262B', '#CB4247'],
  blue: ['#1C426F', '#27548A', '#3C6DA5'],
  night: ['#172646', '#22365F', '#304A7E'],
  green: ['#3E6334', '#4F7A44', '#669358'],
  gold: ['#BE7F14', '#D99A25', '#EBB54B'],
  skin: ['#B87343', '#CF8C5C', '#DEA377'],
  dark: ['#20141A', '#33222A', '#4A343F'],
  cream: ['#DCCFB2', '#F3EAD6', '#FFFCF4'],
  rose: ['#C55A64', '#D8747C', '#E8959C'],
  brown: ['#5F3218', '#7A4424', '#945A35'],
  amber: ['#A4581C', '#C06F2C', '#D68A48'],
  stone: ['#A9A394', '#C9C2B1', '#E2DCCD'],
} as const satisfies Record<string, Thread>

/** Pale thread left behind when stitches are taken out. */
export const PALE: Thread = ['#C5B594', '#D8CBAE', '#E6DBC3']
