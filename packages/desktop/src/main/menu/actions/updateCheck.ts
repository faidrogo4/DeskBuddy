import type { UpdateCheckResult } from 'electron-updater'

/** The part of electron-updater's `AppUpdater` the check relies on. */
export interface StableFirstUpdater {
  readonly currentVersion: { readonly prerelease: ReadonlyArray<string | number> }
  allowPrerelease: boolean
  checkForUpdates(): Promise<UpdateCheckResult | null>
}

/** Runs a check whose "not available" and error events must not reach the user. */
export type QuietRunner = (check: () => Promise<UpdateCheckResult | null>) => Promise<UpdateCheckResult | null>

/**
 * Check for an update, preferring stable releases.
 *
 * electron-updater puts a pre-release install (e.g. 0.21.0-dev.4) on a channel
 * named after its pre-release tag ("dev") and then only accepts releases from
 * that channel, so a dev install never sees a newer stable release. For those
 * installs the stable channel is probed first, quietly; only if it has nothing
 * newer does the install's own channel get the visible check. Whichever check
 * runs last is the one `downloadUpdate()` acts on.
 */
export const checkStableFirst = async(
  updater: StableFirstUpdater,
  quietly: QuietRunner
): Promise<UpdateCheckResult | null> => {
  updater.allowPrerelease = false
  if (updater.currentVersion.prerelease.length === 0) {
    return await updater.checkForUpdates()
  }

  // A failed probe (e.g. no stable release yet) just falls through to the dev channel.
  const stable = await quietly(() => updater.checkForUpdates()).catch(() => null)
  if (stable?.isUpdateAvailable) return stable

  updater.allowPrerelease = true
  return await updater.checkForUpdates()
}
