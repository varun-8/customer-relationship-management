import { colors } from '../theme/colors';

// Shared design tokens — single place to tune spacing, radii and elevation app-wide.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

export const shadow = {
  sm: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  md: { shadowColor: '#1E293B', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 12, elevation: 3 },
  lg: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.12, shadowRadius: 20, elevation: 8 },
};

export const tone = {
  primary: { bg: colors.primary, fg: '#FFFFFF', border: colors.primary, soft: colors.primaryBg, softFg: colors.primary },
  success: { bg: '#16A34A', fg: '#FFFFFF', border: '#16A34A', soft: '#F0FDF4', softFg: '#15803D' },
  danger: { bg: '#DC2626', fg: '#FFFFFF', border: '#DC2626', soft: '#FEF2F2', softFg: '#B91C1C' },
  warning: { bg: '#D97706', fg: '#FFFFFF', border: '#D97706', soft: '#FFFBEB', softFg: '#B45309' },
  info: { bg: '#2563EB', fg: '#FFFFFF', border: '#2563EB', soft: '#EFF6FF', softFg: '#1D4ED8' },
  neutral: { bg: '#0F172A', fg: '#FFFFFF', border: '#0F172A', soft: '#F1F5F9', softFg: '#334155' },
};

export { colors };
