export const APP_SECTIONS = [
  'Home',
  'Library',
  'Categories',
  'Dividers',
  'GIF Maker',
  'Settings'
] as const

export type AppSection = (typeof APP_SECTIONS)[number]
export type QuickNavSection = Exclude<AppSection, 'Home'>
