export const SIDEBAR_SECTIONS = [
  'Home',
  'Library',
  'Categories',
  'Dividers',
  'GIF Maker',
  'Profile Layouts',
  'Lyrics'
] as const

export const APP_SECTIONS = [...SIDEBAR_SECTIONS, 'Settings'] as const

export type AppSection = (typeof APP_SECTIONS)[number]
export type QuickNavSection = Exclude<AppSection, 'Home'>
