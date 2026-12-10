import type { RouteRecordRaw } from 'vue-router'
// .vue extensions are explicit so TS resolves them through the *.vue module
// shim in src/types/renderer.d.ts. Vite handles extension-less imports at
// runtime, but vue-tsc needs the suffix.
import App from '@/pages/app.vue'
import Preference from '@/pages/preference.vue'
import General from '@/prefComponents/general/index.vue'
import Editor from '@/prefComponents/editor/index.vue'
import Markdown from '@/prefComponents/markdown/index.vue'
import SpellChecker from '@/prefComponents/spellchecker/index.vue'
import Theme from '@/prefComponents/theme/index.vue'
import Image from '@/prefComponents/image/index.vue'
import Keybindings from '@/prefComponents/keybindings/index.vue'
import DeskBuddy from '@/prefComponents/deskBuddy/index.vue'
import TextStyles from '@/prefComponents/textStyles/index.vue'

const preferencePages: RouteRecordRaw[] = [
  {
    path: '',
    component: General
  },
  {
    path: 'general',
    component: General,
    name: 'general'
  },
  {
    path: 'editor',
    component: Editor,
    name: 'editor'
  },
  {
    path: 'markdown',
    component: Markdown,
    name: 'markdown'
  },
  {
    path: 'spelling',
    component: SpellChecker,
    name: 'spelling'
  },
  {
    path: 'theme',
    component: Theme,
    name: 'theme'
  },
  {
    path: 'image',
    component: Image,
    name: 'image'
  },
  {
    path: 'text-styles',
    component: TextStyles,
    name: 'text-styles'
  },
  {
    path: 'keybindings',
    component: Keybindings,
    name: 'keybindings'
  },
  {
    path: 'buddy',
    component: DeskBuddy,
    name: 'buddy'
  }
]

// A settings window opened at a category carries `type=settings/<category>`.
// Unknown categories fall back to the General page rather than a blank route.
const parseSettingsPage = (type: string | null | undefined): string => {
  const category = type?.match(/^settings\/(.+)$/)?.[1]
  const known = category && preferencePages.some((page) => page.path === category)
  return known ? `/preference/${category}` : '/preference'
}

const routes = (type: string | null | undefined): RouteRecordRaw[] => [
  {
    path: '/',
    redirect: type === 'editor' ? '/editor' : parseSettingsPage(type)
  },
  {
    path: '/editor',
    component: App
  },
  {
    path: '/preference',
    component: Preference,
    children: preferencePages
  }
]

export default routes
