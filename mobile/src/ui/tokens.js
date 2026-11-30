import { colors } from '../theme/colors';

// Shared design tokens — single place to tune spacing, radii and elevation app-wide.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

export const shadow = {
  sm: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  md: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 12, elevation: 3 },
  lg: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.12, shadowRadius: 20, elevation: 8 },
};

export const tone = {
  primary: { bg: colors.primary, fg: '#FFFFFF', border: colors.primary, soft: colors.primaryBg, softFg: colors.primary },
  success: { bg: '#176560', fg: '#FFFFFF', border: '#176560', soft: '#F1F7F6', softFg: '#176560' },
  danger: { bg: '#B4474A', fg: '#FFFFFF', border: '#B4474A', soft: '#FAF2F2', softFg: '#99393C' },
  warning: { bg: '#865B18', fg: '#FFFFFF', border: '#865B18', soft: '#FAF6ED', softFg: '#865B18' },
  info: { bg: '#176560', fg: '#FFFFFF', border: '#176560', soft: '#F1F7F6', softFg: '#176560' },
  neutral: { bg: '#0F172A', fg: '#FFFFFF', border: '#0F172A', soft: '#F1F5F9', softFg: '#334155' },
};

export { colors };
