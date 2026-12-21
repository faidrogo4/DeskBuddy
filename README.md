<p align="center"><img src="docs/assets/logo-small.png" alt="DeskBuddy" width="100" height="100"></p>

<h1 align="center">DeskBuddy</h1>

<div align="center">
  <strong>A markdown editor with a little pixel buddy who keeps you on top of your day.</strong><br>
  Write notes, daily logs and checklists in a clean WYSIWYG editor while Buddy cheers you on.<br>
  <sub>For Windows 10 and 11 (x64 and arm64).</sub>
</div>

<br>

<div align="center">
  <a href="https://github.com/faidrogo4/DeskBuddy/releases/latest">
    <img src="https://img.shields.io/github/v/release/faidrogo4/DeskBuddy?label=latest" alt="Latest release">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/faidrogo4/DeskBuddy.svg" alt="License">
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64%20%7C%20arm64-blue" alt="Platform: Windows x64 and arm64">
</div>

<div align="center">
  <h3>
    <a href="#features">Features</a>
    <span> | </span>
    <a href="#download-and-install">Download</a>
    <span> | </span>
    <a href="#build-from-source">Build</a>
    <span> | </span>
    <a href="#credits">Credits</a>
  </h3>
</div>

![DeskBuddy with a daily log: checklist sections with progress bars, earlier days closed out, and Buddy greeting you with today's open items](docs/assets/deskbuddy.png?raw=true)

## What it is

DeskBuddy is a desktop markdown editor built for the way people actually keep notes: a daily log, a running to-do list, a few files open side by side. Your files stay plain `.md`. Checklist progress bars, Buddy and the animated themes are drawn by the app, not written into your files.

It started as a fork of [MarkText](https://github.com/marktext/marktext). It keeps MarkText's fast WYSIWYG editor and adds a companion, smarter checklists, many more themes and Windows-first packaging.

## Features

### Meet Buddy

Buddy is a small pixel-art companion who lives on top of the editor window.

- **Greets you with today.** At launch Buddy counts today's open checklist items across your open tabs, walks to the first few on screen and points at each one, then says what's left elsewhere and how many items are still open from earlier days.
- **Reacts to what you do.** Switch files and Buddy runs over to the first checklist, heading, code block, table or image on screen and comments on it. Check an item off and Buddy cheers, with bigger reactions at halfway, one left, a streak, and a party hat when a list is done.
- **Likes attention.** Stroke slowly to pet, wiggle to tickle, click to boop, or pick Buddy up to drag, swing or throw. Buddy wanders, blinks, follows your cursor with its eyes, naps when you're idle and holds still while you type.
- **Pick a character.** Buddy can also be Inky the octopus, Pip the frog, Mochi the cat or Sprout the cactus. Each has its own items that pop up now and then, like Inky's captain hat or Pip's lily pad umbrella, and its own way of celebrating a finished list. Switch from **Character** in Buddy's right-click menu or in **Preferences → Desk Buddy**.
- **Yours to customize.** Right-click Buddy, or open **Preferences → Desk Buddy**, to change its name and color, turn sounds or commentary off, or hide it. Buddy respects your system's reduced-motion setting.

Buddy's spoken lines are English only for now. Menus and settings are translated into all 12 app languages.

### Checklists that keep up with your day

- **Checklist sections.** Every task list is drawn as a box with a progress bar ("3 of 8 done · 38%"). Checked items move below a **Completed** divider, and the bar turns gold when everything is done.
- **Close out what won't get done.** Right-click a checklist and choose **Close Out This List** or **Close Out Everything Before Today**. Open items are marked `- [-]`, shown dimmed and struck through, and stop counting as open. Click one to reopen it. Each close-out is a single undo step.
- **Understands dated headings.** Items belong to the nearest dated heading above them, such as `Dec 4, 2026`, `2026-12-04`, `12/4/2026` or `4 December`. That's how Buddy and close-out know what "today" and "before today" mean.

Checklist sections can be turned off in **Preferences → Editor**.

### Themes

- **53 themes** in four groups: 10 light, 23 dark, 4 custom (Caret and Spine, each in light and dark) and 16 animated.
- **Animated themes** play a gentle scene behind your text, from Starfall, Rainy Window and Northern Lights to the newest four: Koi Pond, Balloon Festival, Neon Horizon and Jellyfish Drift. Text sits on a reading surface that keeps WCAG AA contrast, scenes pause while the window is hidden, and **Animate backgrounds** switches the motion off.
- **See before you switch.** Each theme card in **Preferences → Theme** shows the theme's color swatches, and hovering a card previews the editor in that theme.
- **Customize any theme.** Change the font, text, heading, accent, highlight and background colors per theme, with eight bundled fonts and a contrast warning. **Reset theme** undoes it all.

### Tabs and split view

- **Tab groups.** Group tabs as in Chrome, under a named, colored chip you can collapse, rename, recolor or close.
- **Split view.** Right-click a tab and choose **Split View** to edit two files side by side or top and bottom. See [Split View](docs/SPLIT_VIEW.md).

### Writing

- Realtime WYSIWYG preview, plus **Source Code**, **Typewriter** and **Focus** modes.
- [CommonMark](https://spec.commonmark.org) and [GitHub Flavored Markdown](https://github.github.com/gfm/), with selective [Pandoc markdown](https://pandoc.org/MANUAL.html#pandocs-markdown) support.
- Math (KaTeX), Mermaid and PlantUML diagrams, front matter and emoji.
- **Typing assistance:** spell checking (on by default), English autocorrect for common typos, and word completion as you type. Each can be switched off in **Preferences → Spell Checker**.
- Paste images straight from the clipboard, and export to **HTML** or **PDF**.
- Big documents open and type quickly. In testing, a 112 KB file went from 38 seconds to about 5 seconds to open.

## Download and install

DeskBuddy is released for **Windows 10 and 11** on **x64** and **arm64**.

1. Open the [latest release](https://github.com/faidrogo4/DeskBuddy/releases/latest).
2. Download the installer for your machine: `deskbuddy-win-x64-<version>-setup.exe` for most PCs, or `deskbuddy-win-arm64-<version>-setup.exe` for ARM devices such as Snapdragon laptops.
3. Run it. You can pick the install folder, and it adds Start menu and desktop shortcuts.

Rather not install? Each release also has a `.zip` you can unpack and run, which can keep all its settings beside it in [portable mode](docs/end-user/PORTABLE.md). Every release includes `SHA256SUMS.txt` so you can check your download.

The installers aren't code-signed yet, so Windows SmartScreen may warn you the first time. Choose **More info → Run anyway** to continue.

**Updates:** choose **Help → Check for Updates**. An installed copy downloads and installs new releases from GitHub.

**macOS and Linux:** not released right now. Their build scripts are still in the repo, so you can try building them yourself, but they aren't tested.

## Build from source

You'll need Node.js 20.19 or newer, pnpm 10 or newer, Python 3.12 and a C++ toolchain (on Windows, Visual Studio 2022 Build Tools). The full list is in the [build instructions](docs/dev/BUILD.md).

```sh
git clone https://github.com/faidrogo4/DeskBuddy.git
cd DeskBuddy
pnpm install
pnpm dev                # run the app with hot reload
```

```sh
pnpm build:win          # Windows x64 installer and zip, written to dist/
pnpm build:win:arm64    # Windows arm64 installer and zip
pnpm check              # lint and typecheck
pnpm test:unit          # unit tests (Vitest)
pnpm test:e2e           # end-to-end tests (Playwright)
```

The repo is a pnpm workspace. The Electron app lives in `packages/desktop`, the editor engine (muya) in `packages/muya`, and the docs in [`docs/`](docs). [`AGENTS.md`](AGENTS.md) has the full architecture tour, and the [developer docs](docs/dev/README.md) go deeper.

**Releases:** changes land on `develop` through pull requests. To publish one, merge a version bump to `package.json` and `packages/desktop/package.json`, then run the **Release DeskBuddy** workflow on `develop`. It builds the Windows installers, tags the version and publishes the release.

## Contributing

Please read the [Contributing Guide](.github/CONTRIBUTING.md) before opening a pull request, and use the issue and PR templates. If you work with an AI agent, run it from the repo root so it picks up [`AGENTS.md`](AGENTS.md).

## Credits

DeskBuddy is built on [**MarkText**](https://github.com/marktext/marktext), the open-source markdown editor created by Luo Ran and developed by the MarkText contributors. The WYSIWYG editor, the muya markdown engine and much of the app come from their work. Thank you.

DeskBuddy's release notes are on the [Releases page](https://github.com/faidrogo4/DeskBuddy/releases). The [changelog in this repo](docs/CHANGELOG.md) covers MarkText's releases from before the fork.

## License

[MIT](LICENSE). DeskBuddy keeps MarkText's MIT license and its copyright notices for Luo Ran and the MarkText contributors, as the license requires.
