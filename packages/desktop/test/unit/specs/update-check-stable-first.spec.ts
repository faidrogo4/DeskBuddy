import { describe, expect, it } from 'vitest'
import type { UpdateCheckResult } from 'electron-updater'
import { checkStableFirst, type QuietRunner, type StableFirstUpdater } from 'main_renderer/menu/actions/updateCheck'

const result = (version: string, isUpdateAvailable: boolean): UpdateCheckResult =>
  ({ isUpdateAvailable, updateInfo: { version } }) as unknown as UpdateCheckResult

interface FakeUpdater extends StableFirstUpdater {
  /** allowPrerelease at the moment of each check, in order. */
  checks: boolean[]
}

/** An updater whose stable and pre-release channels answer with the given results. */
const fakeUpdater = (
  current: string,
  answers: { stable: UpdateCheckResult | Error; prerelease?: UpdateCheckResult }
): FakeUpdater => {
  const updater: FakeUpdater = {
    currentVersion: { prerelease: current.includes('-') ? current.split('-')[1].split('.') : [] },
    allowPrerelease: current.includes('-'),
    checks: [],
    checkForUpdates: async() => {
      updater.checks.push(updater.allowPrerelease)
      const answer = updater.allowPrerelease ? answers.prerelease : answers.stable
      if (answer instanceof Error) throw answer
      return answer ?? null
    }
  }
  return updater
}

const quietRunner = (): QuietRunner & { calls: number } => {
  const runner = (async(check) => {
    runner.calls++
    return await check()
  }) as QuietRunner & { calls: number }
  runner.calls = 0
  return runner
}

describe('checkStableFirst', () => {
  it('checks a stable install once, on the stable channel, with nothing hidden', async() => {
    const updater = fakeUpdater('0.22.0', { stable: result('0.22.1', true) })
    const quietly = quietRunner()

    const found = await checkStableFirst(updater, quietly)

    expect(found?.updateInfo.version).toBe('0.22.1')
    expect(updater.checks).toEqual([false])
    expect(quietly.calls).toBe(0)
  })

  it('offers a dev install the newer stable release (0.21.0-dev.4 → 0.22.0)', async() => {
    const updater = fakeUpdater('0.21.0-dev.4', {
      stable: result('0.22.0', true),
      prerelease: result('0.21.0-dev.4', false)
    })

    const found = await checkStableFirst(updater, quietRunner())

    expect(found?.updateInfo.version).toBe('0.22.0')
    // The stable check is the last one run, so downloadUpdate() fetches 0.22.0.
    expect(updater.checks).toEqual([false])
    expect(updater.allowPrerelease).toBe(false)
  })

  it('falls back to newer dev builds when no newer stable release exists', async() => {
    const updater = fakeUpdater('0.23.0-dev.1', {
      stable: result('0.22.0', false),
      prerelease: result('0.23.0-dev.2', true)
    })
    const quietly = quietRunner()

    const found = await checkStableFirst(updater, quietly)

    expect(found?.updateInfo.version).toBe('0.23.0-dev.2')
    expect(updater.checks).toEqual([false, true])
    // Only the stable probe is quiet; the dev check reports to the user.
    expect(quietly.calls).toBe(1)
  })

  it('still checks the dev channel when the stable probe fails', async() => {
    const updater = fakeUpdater('0.23.0-dev.1', {
      stable: new Error('no stable release'),
      prerelease: result('0.23.0-dev.1', false)
    })

    const found = await checkStableFirst(updater, quietRunner())

    expect(found?.isUpdateAvailable).toBe(false)
    expect(updater.checks).toEqual([false, true])
  })

  it('surfaces a failure of the final check to the caller', async() => {
    const updater = fakeUpdater('0.22.0', { stable: new Error('offline') })
    await expect(checkStableFirst(updater, quietRunner())).rejects.toThrow('offline')
  })
})
