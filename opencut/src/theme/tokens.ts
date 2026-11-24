/**
 * QuantCooks — Sovereign Obsidian Luxury Design Tokens
 *
 * Theme Specifications:
 * - Canvas Background: #000000 (Pure Absolute OLED Black)
 * - Panels & Shell: #16181C (Obsidian Slate Deep Panel)
 * - Elevated Cards & Tracks: #202327 (Elevated Surface)
 * - Borders: #2F3336 (Hairline Crisp 1px Border)
 * - Primary Accent (Quant Studio Flame): #FF6B35 (Sunset Vermilion Orange)
 * - Secondary Accent (Quant Electric Blue): #1D9BF0 (Precision Keyframe Blue)
 * - Text Primary: #EFF3F4 (High Contrast Pearl White)
 * - Text Secondary: #71767B (Muted Neutral Slate)
 * - Success / Verified: #00BA7C (Emerald Green)
 * - Error / Blocked: #F91880 (Vivid Crimson)
 *
 * Conforms to ADR-014 / ADR-015 / ADR-017:
 * - ZERO synthetic single-file dashboards
 * - Zero amber/washed-out orange leaks
 * - Zero emoji clutter in professional editor chrome
 */

export const OBSIDIAN_THEME_TOKENS = {
  colors: {
    // Core Backgrounds
    canvas: '#000000',
    panel: '#16181C',
    elevated: '#202327',
    hover: '#26292E',
    active: '#30343B',

    // Borders & Dividers
    border: '#2F3336',
    borderStrong: '#3E4247',
    borderFocus: '#FF6B35',

    // Typography
    textPrimary: '#EFF3F4',
    textSecondary: '#71767B',
    textMuted: '#53585E',
    textInverse: '#000000',

    // Brand & Functional Accents
    accentPrimary: '#FF6B35',      // Quant Studio Flame (Timeline playhead, primary CTA)
    accentSecondary: '#1D9BF0',    // Electric Blue (Keyframe nodes, video clips)
    accentHover: '#FF8254',
    accentDim: 'rgba(255, 107, 53, 0.14)',
    accentSecondaryDim: 'rgba(29, 155, 240, 0.14)',

    // Track Type Identifiers (Audio, Video, Motion, Caption)
    trackVideo: '#1D9BF0',         // Electric Blue
    trackAudio: '#00BA7C',         // Emerald Green
    trackMotion: '#A855F7',        // Purple Violet
    trackCaption: '#FF6B35',       // Vermilion Orange

    // Semantic States
    success: '#00BA7C',
    warning: '#F59E0B',
    danger: '#F91880',
    info: '#1D9BF0',
  },
  typography: {
    fontSans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    fontSize: {
      xs: '11px',
      sm: '12px',
      base: '13px',
      md: '14px',
      lg: '16px',
      xl: '18px',
      '2xl': '24px',
    },
  },
  dimensions: {
    topbarHeight: '48px',
    timelineRulerHeight: '28px',
    trackHeaderWidth: '220px',
    trackHeightDefault: '48px',
    trackHeightCompact: '32px',
    panelBorderRadius: '8px',
    buttonBorderRadius: '6px',
  },
} as const;

export type ObsidianTheme = typeof OBSIDIAN_THEME_TOKENS;
