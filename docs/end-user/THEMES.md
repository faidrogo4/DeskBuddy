# Themes

DeskBuddy includes 53 built-in themes in four groups: 10 light, 23 dark, 4 custom and 16 animated. Each theme sets the colors of the editor and the window, including syntax highlighting.

The names below match the labels in the **Theme** menu. The id saved in `preferences.json` under `theme` can differ, for example _Buddy Light_ → `light`, _Buddy Dark_ → `dark`, _Graphite Light_ → `graphite` and _Ulysses Light_ → `ulysses`. The full label-to-id mapping lives in `packages/desktop/src/main/menu/templates/theme.ts`, and the animated themes are defined in `packages/desktop/src/common/animatedThemes.ts`.

## Light Themes

| Theme                 | Description                                               |
| --------------------- | --------------------------------------------------------- |
| **Ayu Light**         | Warm, comfortable light theme with soft colors            |
| **Buddy Light**       | Clean, minimal light theme with a tomato accent (default) |
| **Catppuccin Latte**  | Soothing pastel theme with warm tones                     |
| **Everforest Light**  | Nature-inspired green-tinted light theme                  |
| **Graphite Light**    | Cool gray-toned light theme                               |
| **Gruvbox Light**     | Retro groove with warm, earthy colors                     |
| **Rosé Pine Dawn**    | Elegant theme with subtle rose accents                    |
| **Solarized Light**   | Classic precision color scheme                            |
| **Tokyo Night Light** | Modern light variant of Tokyo Night                       |
| **Ulysses Light**     | Inspired by the Ulysses writing app                       |

## Dark Themes

| Theme                 | Description                                   |
| --------------------- | --------------------------------------------- |
| **Ayu Dark**          | Deep, comfortable dark theme                  |
| **Ayu Mirage**        | Softer dark variant of Ayu                    |
| **Buddy Dark**        | Warm, minimal dark theme with a tomato accent |
| **Catppuccin Mocha**  | Rich, warm dark pastel theme                  |
| **cyberdream**        | Neon-accented futuristic dark theme           |
| **Dracula**           | Popular purple-tinted dark theme              |
| **Everforest Dark**   | Nature-inspired forest dark theme             |
| **Gruvbox Dark**      | Retro groove with warm dark colors            |
| **Horizon Dark**      | Vibrant warm dark theme                       |
| **Kanagawa**          | Inspired by Hokusai's Great Wave painting     |
| **Material Dark**     | Google Material Design dark theme             |
| **Monokai Pro**       | Professional variant of the classic Monokai   |
| **Nightfox**          | Cool-toned dark theme with good contrast      |
| **Nord**              | Arctic, bluish clean dark theme               |
| **One Dark**          | Atom editor's signature dark theme            |
| **Oxocarbon Dark**    | IBM Carbon-inspired minimal dark theme        |
| **Palenight**         | Elegant purple-tinted dark theme              |
| **Rosé Pine**         | Soho vibes with muted rose tones              |
| **Rosé Pine Moon**    | Darker variant of Rosé Pine                   |
| **Solarized Dark**    | Classic precision dark color scheme           |
| **Synthwave '84**     | Retro 80s neon aesthetic                      |
| **Tokyo Night**       | Modern VSCode-inspired dark theme             |
| **Tokyo Night Storm** | Higher contrast Tokyo Night variant           |

## Custom Themes

DeskBuddy's own themes, in the **Custom Themes** group.

| Theme           | Description                   |
| --------------- | ----------------------------- |
| **Caret Light** | Cobalt accent on a light page |
| **Caret Dark**  | Cobalt accent on a dark page  |
| **Spine Light** | Ink and marigold, light       |
| **Spine Dark**  | Ink and marigold, dark        |

## Animated Themes

Animated themes paint a gentle scene behind the window. Text sits on a translucent reading surface whose colors keep WCAG AA contrast however bright or dark the scene behind it gets.

| Theme                | Mode  | Scene                                                               |
| -------------------- | ----- | ------------------------------------------------------------------- |
| **Starfall**         | Dark  | A night sky with shooting stars                                     |
| **Meadow Breeze**    | Light | Rolling hills of grass swaying in a slow breeze, with a lone tree   |
| **Seaside Morning**  | Light | Waves, sun glitter on the water and a sailboat on the horizon       |
| **Rainy Window**     | Dark  | Raindrops sliding down a window over blurry city lights             |
| **Firefly Forest**   | Dark  | Fireflies and low mist drifting through a forest at night           |
| **Tea & Lamplight**  | Dark  | A lamp-lit room with a steaming mug and a cat on the windowsill     |
| **Snowy Cabin**      | Dark  | A small cottage in falling snow, with smoke rising from the chimney |
| **Sakura Drift**     | Light | Cherry blossom petals falling from a branch                         |
| **Autumn Hollow**    | Light | Autumn leaves drifting down                                         |
| **Northern Lights**  | Dark  | Aurora ribbons above snow-capped ridges                             |
| **Sunbeam Nap**      | Light | Sunbeams across the floor, swaying leaf shadows and a cat on a rug  |
| **Rooftop Sunset**   | Dark  | Rooftops at dusk, with windows lighting up and string lights        |
| **Koi Pond**         | Light | Koi swimming lazy figure-eights among lily pads and lotus flowers   |
| **Balloon Festival** | Light | Striped hot-air balloons rising past clouds and rolling hills       |
| **Neon Horizon**     | Dark  | Retro synthwave: a banded sun, mountains and a neon grid            |
| **Jellyfish Drift**  | Dark  | Glowing jellyfish, light rays, bubbles and swaying kelp             |

Scenes run at up to 30 frames per second and pause while the window is hidden. Turn **Animate backgrounds** off in **Preferences → Theme** to show a still scene instead. Motion also stops when your system asks for reduced motion.

## Switching Themes

You can switch themes in several ways:

1. **Menu**: open the `Theme` menu and pick a theme.
2. **Preferences**: open `Preferences` → `Theme`. Each card shows the theme's color swatches, and hovering a card for a moment previews the editor in that theme.
3. **Follow System**: turn on "Follow System Theme" to switch between a light and a dark theme with your system setting.

## Customizing a Theme

In `Preferences` → `Theme`, the Customize panel changes the current theme's font, text color, heading color, accent and links, highlight and background. Changes are saved per theme, so a change to a light theme doesn't carry over to a dark one.

- Pick from curated swatches or a custom color. A warning appears if text and background drop below 4.5:1 contrast.
- Eight fonts ship with DeskBuddy: Inter, Nunito, Atkinson Hyperlegible, Lora, Literata, Merriweather, EB Garamond and IBM Plex Mono. Open Sans and the system font are also offered.
- **Reset theme** clears all of the current theme's changes.

For anything beyond that, the **Custom CSS** option in `Preferences` → `Theme` can override theme styles.

## Theme Screenshots

### Light Themes

| Graphite Light                                       | Ulysses Light                                      |
| ---------------------------------------------------- | -------------------------------------------------- |
| ![Graphite Light](../themeImages/graphite-light.png) | ![Ulysses Light](../themeImages/ulysses-light.png) |

| Catppuccin Latte                                         |
| -------------------------------------------------------- |
| ![Catppuccin Latte](../themeImages/catppuccin-latte.png) |

### Dark Themes

| Material Dark                                      | One Dark                                 |
| -------------------------------------------------- | ---------------------------------------- |
| ![Material Dark](../themeImages/material-dark.png) | ![One Dark](../themeImages/one-dark.png) |

| Dracula                                | Nord                             |
| -------------------------------------- | -------------------------------- |
| ![Dracula](../themeImages/dracula.png) | ![Nord](../themeImages/nord.png) |

| Tokyo Night                                    |
| ---------------------------------------------- |
| ![Tokyo Night](../themeImages/tokyo-night.png) |

## Theme Credits

Many of these themes are inspired by popular color schemes from the developer community:

- [Catppuccin](https://github.com/catppuccin/catppuccin) - MIT License
- [Dracula](https://github.com/dracula/dracula-theme) - MIT License
- [Everforest](https://github.com/sainnhe/everforest) - MIT License
- [Gruvbox](https://github.com/morhetz/gruvbox) - MIT License
- [Nord](https://github.com/nordtheme/nord) - MIT License
- [Rosé Pine](https://github.com/rose-pine/rose-pine-theme) - MIT License
- [Solarized](https://github.com/altercation/solarized) - MIT License
- [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme) - MIT License
- [Gogh Themes](https://github.com/Gogh-Co/Gogh) - MIT License (color palette reference)

The light and dark themes come from [MarkText](https://github.com/marktext/marktext), the project DeskBuddy was forked from. Buddy Light and Buddy Dark are MarkText's Cadmium themes with DeskBuddy's colors, and the custom and animated themes were made for DeskBuddy.
