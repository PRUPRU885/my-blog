// 모눈 수첩: 기본 팔레트 (그림 데이터이므로 HEX 상수로 둠, DOM 접근 없음)

export const PALETTE = Object.freeze([
  { name: '먹색', hex: '#2b2722' },
  { name: '잿빛', hex: '#6f675d' },
  { name: '모래색', hex: '#b8ad9e' },
  { name: '아이보리', hex: '#faf7f2' },
  { name: '밤색', hex: '#6b4128' },
  { name: '테라코타', hex: '#a4532c' },
  { name: '살구색', hex: '#f2a97e' },
  { name: '다홍', hex: '#d9533c' },
  { name: '분홍', hex: '#e68aa6' },
  { name: '겨자색', hex: '#e0b23c' },
  { name: '연두', hex: '#9cbf4a' },
  { name: '숲색', hex: '#3e6b48' },
  { name: '청록', hex: '#3f8f8a' },
  { name: '하늘색', hex: '#7fb3d5' },
  { name: '남색', hex: '#34508a' },
  { name: '보라', hex: '#7a5a9e' },
].map((c) => Object.freeze(c)));

export const CUSTOM_NAME = '직접 고른 색';

export const inPalette = (hex) => PALETTE.some((c) => c.hex === hex);

/** 팔레트 색이면 이름, 아니면 '직접 고른 색' */
export const colorName = (hex) => PALETTE.find((c) => c.hex === hex)?.name ?? CUSTOM_NAME;

/** sRGB 상대 휘도 (WCAG 정의) */
export const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

/** 상대 휘도 0.5 이상이면 밝은 색 (체크 아이콘을 먹색으로) */
export const isLight = (hex) => luminance(hex) >= 0.5;

/** WCAG 대비율 */
export const contrastRatio = (hexA, hexB) => {
  const a = luminance(hexA);
  const b = luminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

export const MARK_DARK = '#2b2722';
export const MARK_LIGHT = '#faf7f2';

/**
 * 견본 위 체크 표시 색: 먹색/아이보리 중 실제 대비가 높은 쪽.
 * (휘도 0.5 기준만 쓰면 살구색·겨자색 등에서 아이보리 체크가 2:1 수준으로 낮아져 대비율로 고름)
 */
export const markColor = (hex) =>
  contrastRatio(hex, MARK_DARK) >= contrastRatio(hex, MARK_LIGHT) ? MARK_DARK : MARK_LIGHT;
