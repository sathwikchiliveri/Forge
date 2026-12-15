export const colors = {
  background: '#080B09', backgroundSecondary: '#111713', surface: '#171E19',
  accent: '#A3F75A', accentSecondary: '#6BCB46', text: '#F5F7F4',
  muted: '#9BA69D', border: '#28332B', warning: '#F6C85F',
} as const;
export type ForgePalette = { [Key in keyof typeof colors]: string };
export const lightColors: ForgePalette = {
  background: '#F5F7F4', backgroundSecondary: '#E9EEE9', surface: '#FFFFFF',
  accent: '#4D941B', accentSecondary: '#3B7A18', text: '#131A14',
  muted: '#59665C', border: '#CCD6CD', warning: '#8A5D00',
};
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radii = { sm: 12, md: 18, lg: 24, pill: 999 } as const;
export const typography = { title: 28, heading: 20, body: 15, caption: 12, regular: 'Manrope_400Regular', medium: 'Manrope_500Medium', semibold: 'Manrope_600SemiBold', bold: 'Manrope_700Bold', extraBold: 'Manrope_800ExtraBold' } as const;
