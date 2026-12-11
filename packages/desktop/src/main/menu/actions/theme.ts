import { ipcMain } from 'electron'

// Applies a theme on the app's behalf (e.g. following the OS light/dark switch).
export const selectTheme = (theme: string): void => {
  ipcMain.emit('set-user-preference', { theme })
}

export const setFollowSystemTheme = (followSystemTheme: boolean): void => {
  ipcMain.emit('set-user-preference', { followSystemTheme })
}

// The user picked this theme, which overrides following the system theme.
export const pickTheme = (theme: string): void => {
  ipcMain.emit('set-user-preference', { followSystemTheme: false, theme })
}
