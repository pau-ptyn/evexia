export type LogoVariant = 'a' | 'b' | 'c'

/** Marks are drawn in a 64 x 64 box. */
export const LOGO_PATHS: Record<LogoVariant, readonly string[]> = {
  // A wave that is also a person bending to the side with one arm over the head.
  a: [
    'M4,59C14,56 17,46 18,36C20,17 33,4.5 53,5.5C59.5,6 59.7,14.2 53.5,14.5C42,15 35.5,22 36,33C36.5,45 44,55 59,59L43,59C37,57 32,52 29.5,46C28,52 25,57 21,59Z',
    'M50,20.5C54.9,20.5 58.5,24 58.5,29C58.5,34 54.9,37.5 50,37.5C45,37.5 41.5,34 41.5,29C41.5,24 45,20.5 50,20.5Z',
  ],
  // A lunge with raised arms: limbs line, head, and the ragged end of the paint.
  b: [
    'M34,27L30,40L47,43L47,57L53,57M30,40L18,49L7,57M34,27L53,8',
    'M29,5C33.3,5 36,8 36,12C36,16 33.3,19 29,19C24.7,19 22,16 22,12C22,8 24.7,5 29,5Z',
    'M0,0H33C39,2 39,7 33,8C41,10 41,16 34,17C38,20 38,24 32,25C42,27 41,33 34,34C39,37 38,42 32,43C40,46 39,51 33,52C38,55 37,61 33,64H0Z',
  ],
  // A swallow. Its wing is one brush stroke with a dry end.
  c: [
    'M61,23C55,18 47,18 41,22C32,29 20,36 3,38C10,41 16,42 21,42C16,47 11,52 8,59C21,56 36,49 45,39C50,33 53,27 61,23Z',
    'M46,30C43,17 32,7 10,4L18,10L6,11L19,17L9,20C22,23 27,30 30,39C37,39 43,36 46,30Z',
  ],
}
