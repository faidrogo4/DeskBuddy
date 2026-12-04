/**
 * Animated themes: a painted canvas scene behind the window, with the text
 * column on a translucent "reading surface". Legibility rests on that
 * surface, not on the scene: `surfaceAlpha` is high enough that `text` and
 * `link` keep WCAG AA contrast even when the surface sits over pure black or
 * pure white (see animated-themes.spec.ts).
 */
export interface AnimatedThemeDef {
  id: string
  /** i18n key suffix under menu.theme / preferences.theme. */
  labelKey: string
  dark: boolean
  /** Scene module that paints the background. */
  scene: SceneId
  /** Window color before the first frame, and the scene's dominant tone. */
  sky: string
  /** Opaque reading-surface color; the column uses it at `surfaceAlpha`. */
  surface: string
  surfaceAlpha: number
  text: string
  heading: string
  link: string
  /** Fills: primary button, checkboxes, list markers. */
  accent: string
  /** Label color on `accent` fills. */
  onAccent: string
  highlight: string
  /** Gradient used for the preview card in Preferences. */
  preview: string
}

export type SceneId =
  | 'starfall'
  | 'meadow'
  | 'seaside'
  | 'rain'
  | 'fireflies'
  | 'teaLamp'
  | 'snowCabin'
  | 'sakura'
  | 'autumn'
  | 'aurora'
  | 'sunbeam'
  | 'rooftop'
  | 'koiPond'
  | 'balloons'
  | 'neonGrid'
  | 'deepSea'

export const ANIMATED_THEMES: readonly AnimatedThemeDef[] = [
  {
    id: 'starfall',
    labelKey: 'starfall',
    dark: true,
    scene: 'starfall',
    sky: '#0f1630',
    surface: '#151c36',
    surfaceAlpha: 0.84,
    text: '#e4e7f2',
    heading: '#ffffff',
    link: '#ffd37a',
    accent: '#ffd37a',
    onAccent: '#1a1530',
    highlight: '#ffd37a',
    preview: 'linear-gradient(180deg, #0b1026 0%, #1d2650 70%, #3a3566 100%)'
  },
  {
    id: 'meadow-breeze',
    labelKey: 'meadowBreeze',
    dark: false,
    scene: 'meadow',
    sky: '#bfe0f2',
    surface: '#fbfaf2',
    surfaceAlpha: 0.88,
    text: '#2d3828',
    heading: '#1f2b1b',
    link: '#24652f',
    accent: '#2f7a3d',
    onAccent: '#ffffff',
    highlight: '#ffe066',
    preview: 'linear-gradient(180deg, #a9d6ef 0%, #d9eef5 55%, #8cc271 56%, #5e9e4f 100%)'
  },
  {
    id: 'seaside-morning',
    labelKey: 'seasideMorning',
    dark: false,
    scene: 'seaside',
    sky: '#cfe8ef',
    surface: '#f8fbfb',
    surfaceAlpha: 0.88,
    text: '#24353f',
    heading: '#172631',
    link: '#0b6479',
    accent: '#147489',
    onAccent: '#ffffff',
    highlight: '#9fd3ff',
    preview: 'linear-gradient(180deg, #f7d9c4 0%, #cfe8ef 45%, #6fb3c7 60%, #2f7f99 100%)'
  },
  {
    id: 'rainy-window',
    labelKey: 'rainyWindow',
    dark: true,
    scene: 'rain',
    sky: '#1b2230',
    surface: '#1c2330',
    surfaceAlpha: 0.84,
    text: '#dde3ec',
    heading: '#f4f7fb',
    link: '#f2b866',
    accent: '#f2b866',
    onAccent: '#2a1d0c',
    highlight: '#f2b866',
    preview: 'linear-gradient(180deg, #2a3142 0%, #1b2230 60%, #3b2f2a 100%)'
  },
  {
    id: 'firefly-forest',
    labelKey: 'fireflyForest',
    dark: true,
    scene: 'fireflies',
    sky: '#0e1a16',
    surface: '#13201b',
    surfaceAlpha: 0.84,
    text: '#dae7db',
    heading: '#f1f8ee',
    link: '#e6e07a',
    accent: '#e6e07a',
    onAccent: '#1d1e0a',
    highlight: '#e6e07a',
    preview: 'linear-gradient(180deg, #172a33 0%, #0f1f19 60%, #0a1410 100%)'
  },
  {
    id: 'tea-and-lamplight',
    labelKey: 'teaAndLamplight',
    dark: true,
    scene: 'teaLamp',
    sky: '#2a1c15',
    surface: '#2b1f18',
    surfaceAlpha: 0.86,
    text: '#efe1d0',
    heading: '#fff3e3',
    link: '#f3a865',
    accent: '#f3a865',
    onAccent: '#2b1608',
    highlight: '#ffb38a',
    preview: 'linear-gradient(180deg, #4a2f20 0%, #2a1c15 65%, #6b3f22 100%)'
  },
  {
    id: 'snowy-cabin',
    labelKey: 'snowyCabin',
    dark: true,
    scene: 'snowCabin',
    sky: '#1a2438',
    surface: '#1a2336',
    surfaceAlpha: 0.84,
    text: '#e1e8f2',
    heading: '#ffffff',
    link: '#ffbb78',
    accent: '#ffbb78',
    onAccent: '#2b1a0a',
    highlight: '#9fd3ff',
    preview: 'linear-gradient(180deg, #1a2438 0%, #2c3b5a 65%, #dfe7f2 66%, #b9c7da 100%)'
  },
  {
    id: 'sakura-drift',
    labelKey: 'sakuraDrift',
    dark: false,
    scene: 'sakura',
    sky: '#fbe7ee',
    surface: '#fffafb',
    surfaceAlpha: 0.88,
    text: '#3e2e35',
    heading: '#2e1f26',
    link: '#a62c56',
    accent: '#c2416c',
    onAccent: '#ffffff',
    highlight: '#ffadc6',
    preview: 'linear-gradient(180deg, #dbe9f7 0%, #fbe7ee 60%, #f4c6d6 100%)'
  },
  {
    id: 'autumn-hollow',
    labelKey: 'autumnHollow',
    dark: false,
    scene: 'autumn',
    sky: '#f6dcb8',
    surface: '#fffaf2',
    surfaceAlpha: 0.88,
    text: '#3c2d21',
    heading: '#2b1e14',
    link: '#9a4016',
    accent: '#b8521f',
    onAccent: '#ffffff',
    highlight: '#ffb38a',
    preview: 'linear-gradient(180deg, #f9e3c2 0%, #f1c48d 55%, #c9733a 100%)'
  },
  {
    id: 'northern-lights',
    labelKey: 'northernLights',
    dark: true,
    scene: 'aurora',
    sky: '#08121f',
    surface: '#0f1a2a',
    surfaceAlpha: 0.84,
    text: '#dbe8ef',
    heading: '#f4fbff',
    link: '#7fe0c0',
    accent: '#7fe0c0',
    onAccent: '#082019',
    highlight: '#9be8b4',
    preview: 'linear-gradient(180deg, #08121f 0%, #134a4a 40%, #2b2f5e 70%, #08121f 100%)'
  },
  {
    id: 'sunbeam-nap',
    labelKey: 'sunbeamNap',
    dark: false,
    scene: 'sunbeam',
    sky: '#f3e3cd',
    surface: '#fffaf1',
    surfaceAlpha: 0.88,
    text: '#3a2f26',
    heading: '#2a211a',
    link: '#8a4b1f',
    accent: '#a35f2c',
    onAccent: '#ffffff',
    highlight: '#ffe066',
    preview: 'linear-gradient(135deg, #fff1d6 0%, #f3e3cd 45%, #c9a27a 100%)'
  },
  {
    id: 'rooftop-sunset',
    labelKey: 'rooftopSunset',
    dark: true,
    scene: 'rooftop',
    sky: '#2b1d3a',
    surface: '#24192f',
    surfaceAlpha: 0.85,
    text: '#eee2ee',
    heading: '#fff4fa',
    link: '#ffb38a',
    accent: '#ffb38a',
    onAccent: '#2e1428',
    highlight: '#d7b8ff',
    preview: 'linear-gradient(180deg, #3b2a5c 0%, #c4587a 50%, #f3a26b 75%, #2b1d3a 100%)'
  },
  {
    id: 'koi-pond',
    labelKey: 'koiPond',
    dark: false,
    scene: 'koiPond',
    sky: '#8fc7bb',
    surface: '#f7fbf8',
    surfaceAlpha: 0.88,
    text: '#21352f',
    heading: '#13241f',
    link: '#0b6355',
    accent: '#127466',
    onAccent: '#ffffff',
    highlight: '#ffd08a',
    preview: 'radial-gradient(circle at 30% 40%, #b9e3d6 0%, #7dbfb1 45%, #3f8f86 100%)'
  },
  {
    id: 'balloon-festival',
    labelKey: 'balloonFestival',
    dark: false,
    scene: 'balloons',
    sky: '#f6e2cf',
    surface: '#fffaf4',
    surfaceAlpha: 0.88,
    text: '#3a2d2a',
    heading: '#271c19',
    link: '#9c3324',
    accent: '#b5432f',
    onAccent: '#ffffff',
    highlight: '#ffd47a',
    preview: 'linear-gradient(180deg, #a9cdea 0%, #f6e2cf 60%, #f3b98e 85%, #9fb87d 100%)'
  },
  {
    id: 'neon-horizon',
    labelKey: 'neonHorizon',
    dark: true,
    scene: 'neonGrid',
    sky: '#140c2a',
    surface: '#1a1030',
    surfaceAlpha: 0.85,
    text: '#ece4ff',
    heading: '#ffffff',
    link: '#ff8ad8',
    accent: '#ff8ad8',
    onAccent: '#2a0a24',
    highlight: '#55d8e6',
    preview: 'linear-gradient(180deg, #140c2a 0%, #4a1f6e 45%, #ff6fb5 58%, #1b0f33 60%, #2a1450 100%)'
  },
  {
    id: 'jellyfish-drift',
    labelKey: 'jellyfishDrift',
    dark: true,
    scene: 'deepSea',
    sky: '#061a2b',
    surface: '#0a2033',
    surfaceAlpha: 0.85,
    text: '#d9eef7',
    heading: '#f2fbff',
    link: '#8fe3ff',
    accent: '#8fe3ff',
    onAccent: '#04212e',
    highlight: '#b48cff',
    preview: 'linear-gradient(180deg, #14476b 0%, #0a2a45 45%, #061a2b 100%)'
  }
]

const byId = new Map(ANIMATED_THEMES.map((def) => [def.id, def]))

export const getAnimatedTheme = (id: string | undefined): AnimatedThemeDef | undefined =>
  id ? byId.get(id) : undefined

export const isAnimatedThemeId = (id: string | undefined): boolean => !!getAnimatedTheme(id)
