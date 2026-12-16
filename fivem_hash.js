export const MASK32 = 0xFFFFFFFF;

export function joaat(s) {
  let h = 0;
  const lower = s.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    h = (h + lower.charCodeAt(i)) >>> 0;
    h = (h + ((h << 10) >>> 0)) >>> 0;
    h = (h ^ (h >>> 6)) >>> 0;
  }
  h = (h + ((h << 3) >>> 0)) >>> 0;
  h = (h ^ (h >>> 11)) >>> 0;
  h = (h + ((h << 15) >>> 0)) >>> 0;
  if (h >= 0x80000000) {
    h -= 0x100000000;
  }
  return h;
}

export const FIVEM_COMPOUND_OPS = {
  '+=': '+',
  '-=': '-',
  '*=': '*',
  '/=': '/',
  '^=': '^',
  '&=': '&',
  '|=': '|',
  '<<=': '<<',
  '>>=': '>>',
};
