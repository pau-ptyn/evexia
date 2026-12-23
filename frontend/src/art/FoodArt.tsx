import { C } from './palette'
import { Fill, Line } from './Paint'
import { round } from './paths'
import { blob, riceGrains, type FoodKind } from './foodPaths'

interface Spot {
  cx: number
  cy: number
  /** Half of the drawing's width. */
  r: number
}

function Rice({ cx, cy, r }: Spot) {
  const shape = blob(cx, cy, r, r * 0.86, 13, 0.9, 1.05, 21)
  const grains = riceGrains(cx, cy, r, 22)
  return (
    <>
      <Fill d={shape} fill="#B9CBCB" transform="translate(1.5,3)" />
      <Fill d={shape} fill="#F3F6F1" />
      <Line d={grains.dark} stroke="#C9D6D3" strokeWidth={Math.max(1.2, r * 0.05)} />
      <Line d={grains.light} stroke="#FFFFFF" strokeWidth={Math.max(1.4, r * 0.055)} />
      <Line d={`M${cx - r * 0.6},${cy + r * 0.35}Q${cx},${cy + r * 0.75} ${cx + r * 0.62},${cy + r * 0.3}`} stroke="#A9BFC0" strokeWidth={1.4} />
    </>
  )
}

function Egg({ cx, cy, r }: Spot) {
  const shape = blob(cx, cy, r, r * 0.88, 11, 0.82, 1.12, 33)
  return (
    <>
      <Fill d={shape} fill={C.ochreD} transform="translate(1,2)" />
      <Fill d={shape} fill="#F7F6EA" stroke={C.ochreD} strokeWidth={Math.max(1, r * 0.05)} />
      <circle cx={cx + r * 0.08} cy={cy - r * 0.04} r={round(r * 0.42)} fill={C.ochre} stroke={C.ochreD} strokeWidth={1.2} />
      <Line
        d={`M${round(cx - r * 0.16)},${round(cy - r * 0.14)}Q${round(cx - r * 0.06)},${round(cy - r * 0.32)} ${round(cx + r * 0.14)},${round(cy - r * 0.33)}`}
        stroke="#F9DD98"
        strokeWidth={Math.max(1.6, r * 0.08)}
      />
    </>
  )
}

const CHUNKS = [
  'M-15,-6C-10,-14 6,-14 14,-8C19,-3 17,7 9,10C0,14 -12,12 -16,5Z',
  'M-13,-9C-4,-14 12,-11 15,-2C17,7 8,12 -2,11C-13,10 -18,0 -13,-9Z',
  'M-17,0C-15,-9 -3,-12 6,-10C17,-8 19,3 12,8C4,12 -16,11 -17,0Z',
]

function Chunk({ x, y, s, turn, kind }: { x: number; y: number; s: number; turn: number; kind: number }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${turn}) scale(${s})`}>
      <Fill d={CHUNKS[kind]} fill="#4A2318" transform="translate(1,3.4)" />
      <Fill d={CHUNKS[kind]} fill="#8A4526" />
      <Fill d="M-11,-5C-6,-10 5,-10 10,-6C5,-3 -5,-1 -11,-5Z" fill="#B9693A" />
      <Line d="M-9,3Q0,7 9,3M-5,-6Q1,-8 6,-6.5" stroke="#E0A265" strokeWidth={1.3} />
    </g>
  )
}

function Bay({ x, y, s, turn }: { x: number; y: number; s: number; turn: number }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${turn}) scale(${s})`}>
      <Fill d="M-14,0C-7,-8 7,-8 15,0C7,7 -7,7 -14,0Z" fill={C.leaf} />
      <Line d="M-17,0H11M-6,0l4,-4M-1,0l4,-4M-4,0l4,3.6M2,0l4,3.4" stroke={C.leafL} strokeWidth={1} />
    </g>
  )
}

const PEPPER = [[-20, -15], [18, -17], [27, 6], [-5, 21], [4, -3], [-28, 4]] as const

function Stew({ cx, cy, r }: Spot) {
  const s = r / 41
  const sauce = blob(cx, cy, 41 * s, 30 * s, 12, 0.92, 1.08, 91)
  return (
    <>
      <Fill d={sauce} fill="#5E2B19" />
      <Line d={sauce} stroke="#A35A2F" strokeWidth={1.2} />
      <Chunk x={cx - 15 * s} y={cy - 9 * s} s={s * 0.98} turn={-12} kind={0} />
      <Chunk x={cx + 16 * s} y={cy - 7 * s} s={s * 0.92} turn={24} kind={1} />
      <Chunk x={cx} y={cy + 11 * s} s={s * 0.98} turn={4} kind={2} />
      <Bay x={cx + 17 * s} y={cy + 14 * s} s={s * 0.7} turn={-28} />
      {PEPPER.map(([a, b]) => (
        <circle key={a} cx={cx + a * s} cy={cy + b * s} r={round(2 * s)} fill={C.hair} />
      ))}
    </>
  )
}

/** The rest are drawn in a box from -24 to 24. */
function Chicken() {
  const meat = 'M-19,-2C-20,-13 -9,-19 2,-16C12,-14 16,-6 13,1C10,9 2,10 -5,12C-13,13 -18,7 -19,-2Z'
  return (
    <>
      <Fill d={meat} fill="#5E2B19" transform="translate(1.4,3)" />
      <Fill d="M8,3L16,11C19,9 23,12 21,15C23,18 19,21 16.5,19C13,20 11,17 12.5,14.5L4,7Z" fill="#F7F6EA" stroke={C.ochreD} strokeWidth={1.1} />
      <Fill d={meat} fill="#B9693A" />
      <Fill d="M-16,-3C-15,-11 -7,-15 1,-13C7,-12 9,-8 5,-6C-2,-3 -8,-4 -16,-3Z" fill="#D88F4C" />
      <Line d="M-13,3Q-6,8 2,5M-10,-9Q-4,-12 2,-10M7,-4Q9,-1 7,3" stroke="#F0C063" strokeWidth={1.5} />
      <Line d="M-15,2Q-12,8 -6,9" stroke="#8A4526" strokeWidth={1.5} />
    </>
  )
}

function Fish() {
  const body = 'M-22,1C-16,-9 -3,-12 7,-5L20,-12C18,-5 18,5 21,12L7,6C-3,13 -17,11 -22,1Z'
  return (
    <>
      <Fill d={body} fill={C.seaD} transform="translate(1,2.6)" opacity={0.6} />
      <Fill d={body} fill={C.seaL} />
      <Fill d="M-20,3C-13,9 -3,10 6,5C-2,5 -12,6 -20,3Z" fill={C.plasterHi} />
      <Fill d="M-6,-9.5Q0,-16 6,-6Z" fill={C.sea} />
      <Line d="M-11,-7Q-7,0 -11,7M-5,-5Q-2,0 -5,5M1,-5Q4,0 1,4M12,-4L17,-7M12,2L17,5" stroke={C.seaD} strokeWidth={1.5} />
      <circle cx={-16} cy={-1.5} r={1.7} fill={C.hair} />
    </>
  )
}

function Vegetables() {
  const leaf = (turn: number, x: number, fill: string) => (
    <g transform={`translate(${x},12) rotate(${turn})`}>
      <Fill d="M-2,8C-3,0 -13,-4 -12,-16C-11,-26 -3,-29 1,-28C9,-28 13,-20 11,-12C9,-4 3,0 2.5,8Z" fill={fill} />
      <Fill d="M-2.5,9C-2,-2 -1.5,-12 .5,-23C1.5,-12 2.5,-2 3,9Z" fill="#DCE8D2" />
      <Line d="M0,-7L-7,-13M1,-7L7,-12M0,-14L-5,-19M1,-14L5,-18" stroke="#DCE8D2" strokeWidth={1.2} />
    </g>
  )
  return (
    <>
      {leaf(-34, -5, '#2F5D50')}
      {leaf(32, 6, '#2F5D50')}
      {leaf(-2, 0, C.leaf)}
      <Line d="M-7,15Q0,18.5 8,15" stroke={C.ochre} strokeWidth={3} />
    </>
  )
}

function Bowl({ inside, children }: { inside: string; children: React.ReactNode }) {
  return (
    <>
      <Fill d="M-22,-4C-21,10 -13,18 0,18C13,18 21,10 22,-4Z" fill={C.seaD} transform="translate(.8,2.4)" opacity={0.5} />
      <Fill d="M-22,-4C-21,10 -13,18 0,18C13,18 21,10 22,-4Z" fill={C.plasterHi} stroke={C.sea} strokeWidth={1.6} />
      <Line d="M-18.5,6Q-15.5,2 -12.3,7T-6,8.5T0,9.3T6,8.5T12.3,7T18.5,5" stroke={C.sea} strokeWidth={1.7} />
      <ellipse cx={0} cy={-4.5} rx={22} ry={8.5} fill={C.plasterHi} stroke={C.sea} strokeWidth={1.6} />
      <ellipse cx={0} cy={-4.5} rx={18.5} ry={6.2} fill={inside} />
      {children}
    </>
  )
}

function Noodles() {
  return (
    <>
      <Bowl inside={C.ochreD}>
        <Fill d="M-17,-5C-15,-15 -6,-18 1,-17C10,-17 16,-12 17,-5C10,1 -10,1 -17,-5Z" fill={C.ochre} />
        <Line d="M-14,-5C-12,-13 -4,-14 0,-9S9,-4 13,-9M-9,-3C-7,-9 0,-7 3,-4M-8,-13C-2,-17 5,-14 8,-11M2,-14C8,-14 12,-11 14,-5" stroke="#F6DB9A" strokeWidth={1.7} />
        <Line d="M-10,-9C-7,-5 -2,-3 2,-7M5,-9C8,-9 10,-5 8,-2" stroke={C.ochreD} strokeWidth={1.2} />
      </Bowl>
      <Fill d="M-5,-12l5,-2l2,3l-5,2Z" fill={C.leaf} />
      <Fill d="M6,-7l4,1l-1,3l-4,-1Z" fill={C.sin} />
    </>
  )
}

function Soup() {
  return (
    <>
      <Bowl inside="#D98E3F">
        <Line d="M-13,-5Q-8,-8 -3,-7M5,-2Q10,-2 13,-4" stroke="#F0C063" strokeWidth={1.4} />
        <Fill d="M-6,-3C-3,-7 3,-7 5,-4C3,-1 -4,-1 -6,-3Z" fill="#8A4526" />
        <Fill d="M5,-7q5,-3 8,0q-4,3 -8,0ZM-13,-3q3,-3 6,-1q-2,3 -6,1Z" fill={C.leaf} />
      </Bowl>
      <Line d="M-6,-15q-3,-3 0,-5t0,-4M4,-15q-3,-3 0,-5t0,-4" stroke={C.seaL} strokeWidth={1.7} />
    </>
  )
}

function Bread() {
  const loaf = 'M-21,6C-22,-7 -12,-14 1,-14C14,-14 22,-6 21,6C20,13 -20,13 -21,6Z'
  return (
    <>
      <Fill d={loaf} fill="#8A5714" transform="translate(1,2.6)" />
      <Fill d={loaf} fill="#D99A45" />
      <Fill d="M-16,-2C-13,-9 -5,-11 2,-11C9,-11 14,-8 16,-4C6,-7 -6,-6 -16,-2Z" fill="#F0C882" />
      <Line d="M-12,1Q0,-5 13,0" stroke="#8A5714" strokeWidth={1.7} />
      <Line d="M-9,-7h.1M-2,-9h.1M5,-8h.1M10,-5h.1M-5,-4h.1M2,-5h.1M-14,5h.1M9,5h.1M-3,5h.1" stroke="#FBF3DF" strokeWidth={2} />
    </>
  )
}

function Fruit() {
  const mango = 'M-17,7C-20,-3 -13,-13 -2,-14C9,-16 19,-8 18,2C17,13 5,18 -4,16C-10,15 -15,12 -17,7Z'
  return (
    <>
      <Fill d={mango} fill="#8A5714" transform="translate(1,2.4)" opacity={0.8} />
      <Fill d={mango} fill={C.ochre} />
      <Fill d="M8,-14C16,-11 19,-4 18,3C17,11 10,15 3,16C12,8 14,-3 8,-14Z" fill="#C8623A" opacity={0.75} />
      <Line d="M-13,3C-14,-4 -9,-9 -4,-10" stroke="#F9DD98" strokeWidth={2.4} />
      <Line d="M-2,-14Q-2,-18 1,-21" stroke={C.skinD} strokeWidth={2} />
      <Fill d="M0,-17C5,-24 14,-24 19,-19C13,-14 6,-14 0,-17Z" fill={C.leaf} />
      <Line d="M2,-17.5Q10,-20 16,-19" stroke={C.leafL} strokeWidth={1} />
    </>
  )
}

function Drink() {
  return (
    <>
      <Line d="M3,-8L8,-22L14,-23" stroke={C.sin} strokeWidth={2.4} />
      <Fill d="M-13,-15C-5,-13 6,-13 13,-15L10,18C5,20.5 -5,20.5 -10,18Z" fill={C.plasterHi} stroke={C.sea} strokeWidth={1.7} />
      <Fill d="M-11.5,-6Q-6,-9 0,-6T11.5,-6L9,16.5C4,18.5 -4,18.5 -9,16.5Z" fill={C.seaL} />
      <Fill d="M-6,-3l6,-1l1,6l-6,1ZM2,3l5,1l-1,5l-5,-1Z" fill="#CFE2E3" opacity={0.9} />
      <Line d="M-7.5,6L-6.5,13" stroke="#CFE2E3" strokeWidth={1.7} />
    </>
  )
}

function Dessert() {
  return (
    <>
      <ellipse cx={0} cy={12} rx={22.5} ry={7.5} fill={C.plasterHi} stroke={C.sea} strokeWidth={1.6} />
      <ellipse cx={0} cy={11} rx={18} ry={4.8} fill="#A3511F" />
      <Fill d="M-12,-9C-13,-3 -16,4 -16,9C-10,14.5 10,14.5 16,9C16,4 13,-3 12,-9Z" fill={C.ochre} />
      <Fill d="M6,-6C7,1 9,6 10,12C13,11 15,10 16,9C16,4 13,-3 12,-9Z" fill={C.ochreD} opacity={0.6} />
      <Fill d="M-12.5,-9C-12,-15 12,-15 12.5,-9C13,-4 11,-1 9,-3S5,-3 3,0S-3,1 -5,-3S-9,1 -11,-2C-13,-4 -12.5,-7 -12.5,-9Z" fill="#A3511F" />
      <Line d="M-7,-10.5Q0,-13 6,-11" stroke="#E0A265" strokeWidth={1.6} />
    </>
  )
}

function Other() {
  return (
    <>
      <ellipse cx={1} cy={2.5} rx={21.5} ry={21} fill={C.seaD} opacity={0.35} />
      <circle r={21} fill={C.plasterHi} stroke={C.sea} strokeWidth={2} />
      <circle r={14.5} fill="#E2EAE5" stroke={C.ochre} strokeWidth={1.6} />
      <Line d="M0,0c1.4,-2 4.2,-.6 3.8,1.8c-.5,3.6 -5.4,4.2 -7.4,1.2c-2.4,-4 .6,-8.6 5,-8.6c3.6,0 6,2.2 6.8,5" stroke={C.sea} strokeWidth={2} />
    </>
  )
}

const SMALL = { chicken: Chicken, fish: Fish, vegetables: Vegetables, noodles: Noodles, soup: Soup, bread: Bread, fruit: Fruit, drink: Drink, dessert: Dessert, other: Other }

/** One food, for use inside any svg. */
export function FoodArt({ kind, cx, cy, r }: Spot & { kind: FoodKind }) {
  if (kind === 'rice') return <Rice cx={cx} cy={cy} r={r} />
  if (kind === 'egg') return <Egg cx={cx} cy={cy} r={r} />
  if (kind === 'meat') return <Stew cx={cx} cy={cy} r={r} />
  const Art = SMALL[kind]
  return (
    <g transform={`translate(${cx},${cy}) scale(${round((r / 24) * 100) / 100})`}>
      <Art />
    </g>
  )
}
