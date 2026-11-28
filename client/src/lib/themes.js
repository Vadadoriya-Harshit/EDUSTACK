export const THEME_PRESETS = [
  { id: 'aurora', name: 'Aurora Indigo', tagline: 'Electric indigo & cyan glow', brand: '#6366f1', brand2: '#8b5cf6', brand3: '#06b6d4' },
  { id: 'ocean', name: 'Oceanic Breeze', tagline: 'Crisp sky blue & mint', brand: '#0ea5e9', brand2: '#06b6d4', brand3: '#10b981' },
  { id: 'sunset', name: 'Sunset Coral', tagline: 'Warm tangerine & rose', brand: '#f97316', brand2: '#ec4899', brand3: '#8b5cf6' },
  { id: 'emerald', name: 'Emerald Forest', tagline: 'Fresh jade & aqua teal', brand: '#10b981', brand2: '#14b8a6', brand3: '#0ea5e9' },
  { id: 'royal', name: 'Royal Crimson', tagline: 'Bold ruby & magenta', brand: '#e11d48', brand2: '#db2777', brand3: '#9333ea' },
  { id: 'cyber', name: 'Cyber Neon', tagline: 'Cobalt & electric pink', brand: '#3b82f6', brand2: '#6366f1', brand3: '#ec4899' },
  { id: 'amber', name: 'Solar Gold', tagline: 'Rich amber & ember', brand: '#d97706', brand2: '#f59e0b', brand3: '#ef4444' },
  { id: 'midnight', name: 'Midnight Slate', tagline: 'Minimalist slate & ice', brand: '#475569', brand2: '#64748b', brand3: '#0ea5e9' },
];

export const DEFAULT_CUSTOM = { brand: '#6366f1', brand2: '#8b5cf6', brand3: '#06b6d4' };

export const hexToRgb = (hex = '#6366f1') => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex).trim());
  if (!m) return '99, 102, 241';
  return `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}`;
};

export function resolveColors(paletteId, customColors) {
  if (paletteId === 'custom') {
    const c = customColors || {};
    return {
      brand: /^#[0-9a-f]{6}$/i.test(c.brand) ? c.brand : DEFAULT_CUSTOM.brand,
      brand2: /^#[0-9a-f]{6}$/i.test(c.brand2) ? c.brand2 : DEFAULT_CUSTOM.brand2,
      brand3: /^#[0-9a-f]{6}$/i.test(c.brand3) ? c.brand3 : DEFAULT_CUSTOM.brand3,
    };
  }
  const p = THEME_PRESETS.find((x) => x.id === paletteId) || THEME_PRESETS[0];
  return { brand: p.brand, brand2: p.brand2, brand3: p.brand3 };
}

export function applyPaletteVars(paletteId, customColors, isDark) {
  const { brand, brand2, brand3 } = resolveColors(paletteId, customColors);
  const rgb1 = hexToRgb(brand);
  const rgb2 = hexToRgb(brand2);
  const rgb3 = hexToRgb(brand3);
  const a1 = isDark ? 0.22 : 0.14;
  const a2 = isDark ? 0.14 : 0.10;
  const a3 = isDark ? 0.16 : 0.12;
  const root = document.documentElement;
  root.style.setProperty('--brand', brand);
  root.style.setProperty('--brand-2', brand2);
  root.style.setProperty('--brand-3', brand3);
  root.style.setProperty('--brand-rgb', rgb1);
  root.style.setProperty('--brand2-rgb', rgb2);
  root.style.setProperty('--brand3-rgb', rgb3);
  root.style.setProperty('--grad', `linear-gradient(135deg, ${brand} 0%, ${brand2} 55%, ${brand3} 120%)`);
  root.style.setProperty('--grad-soft', `linear-gradient(135deg, rgba(${rgb1},${a1}), rgba(${rgb2},${a2}) 55%, rgba(${rgb3},${a3}))`);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', brand);
}
