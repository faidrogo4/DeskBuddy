import { normalizeBuddyName } from 'common/deskBuddy'
import { usePreferencesStore } from '@/store/preferences'
import { switchCharacter, type CharacterId } from './characters'
import { normalizeColor } from './sprites'

/**
 * Turns the buddy into another character. A name or color the user never
 * changed follows along; the character is saved last so the buddy's reaction
 * is to its new look rather than to the new name.
 */
export const pickCharacter = (id: CharacterId): void => {
  const preferences = usePreferencesStore()
  const changes = switchCharacter(
    {
      character: preferences.deskBuddyCharacter,
      name: normalizeBuddyName(preferences.deskBuddyName),
      color: normalizeColor(preferences.deskBuddyColor)
    },
    id
  )
  if (changes.deskBuddyName !== undefined) {
    preferences.SET_SINGLE_PREFERENCE({ type: 'deskBuddyName', value: changes.deskBuddyName })
  }
  if (changes.deskBuddyColor !== undefined) {
    preferences.SET_SINGLE_PREFERENCE({ type: 'deskBuddyColor', value: changes.deskBuddyColor })
  }
  preferences.SET_SINGLE_PREFERENCE({ type: 'deskBuddyCharacter', value: changes.deskBuddyCharacter })
}
