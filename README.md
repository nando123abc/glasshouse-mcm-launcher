# MCM TV Launcher

A Mid-Century Modern home screen for LG webOS TVs, built as a custom launcher for [Glasshouse](https://github.com/rorygallagher2024/glasshouse). The palette follows the time of day, the screen dresses up for holidays and birthdays, and everything is designed to be driven from the couch with a Magic Remote.

Plain HTML, CSS and ES5 JavaScript. No frameworks, no build step, no runtime downloads (the Jost typeface is bundled). The only optional network feature is the weather.

![Home in the afternoon palette](screenshots/home-afternoon.jpg)

> The screenshots show the launcher's built-in demo catalogue (generic app names). On the TV, the tiles are your own apps and inputs.

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
  - [Palettes for the time of day](#palettes-for-the-time-of-day)
  - [Simple layout](#simple-layout)
  - [Holidays](#holidays)
  - [Birthdays](#birthdays)
  - [Settings](#settings)
- [Install on the TV](#install-on-the-tv)
- [Preview in a desktop browser](#preview-in-a-desktop-browser)
- [Holidays and birthdays: how they work](#holidays-and-birthdays-how-they-work)
- [OLED care and motion](#oled-care-and-motion)
- [Project layout](#project-layout)
- [Compatibility](#compatibility)
- [Credits](#credits)

---

## Features

- **Two layouts.** *Full*: a hero that follows the focused app, an Apps row, a Recommended row and an Inputs strip. *Simple*: a big clock, date and weather, with connected devices and apps along the bottom.
- **Three palettes for the time of day**: morning (peach, coral, seafoam, lilac), afternoon (mustard, burnt orange, teal, olive) and night (powder blue, cobalt, periwinkle). They can follow sunrise and sunset once a weather location is set.
- **Holiday and birthday themes**: Christmas plus seven other holidays, each with its own palette, artwork, top decoration, falling particles, greeting and countdown chip. Saved birthdays get a full birthday screen or just a greeting.
- **Connected devices** (Simple layout): plugged-in HDMI devices share the bottom row with your apps, devices first or apps first, your choice. With devices first, a *pinned* device (say, a games console) is focused whenever Home opens, so one OK press switches to it.
- **Recommended from your apps**: where webOS allows it, the titles streaming apps put on LG's Home (Continue watching and so on), with artwork. Otherwise, suggestions based on what you usually open next.
- **Remote-first**: spatial navigation with the arrow keys, Magic Remote pointer hover, hold OK on an app to move it, favorite it or hide it from Home. On-screen keyboard for search and text entry.
- **Weather** from [Open-Meteo](https://open-meteo.com) (free, no API key), with an hourly forecast in Simple layout.
- **Remote battery** beside the date (always, or only when it's low).
- **Everything is a setting**: layout, palette, holiday themes, each holiday on or off, birthdays, what shows on Home, 12/24-hour clock, density and background motion.

---

## Screenshots

### Palettes for the time of day

With the palette on *Auto*, Home switches palette through the day: Morning from 05:00 (or sunrise), Afternoon from 12:00, Night from 19:00 (or sunset). The hero artwork changes from a low morning sun to a drifting afternoon sun to a moon with stars.

| Morning | Afternoon | Night |
|---|---|---|
| ![Morning palette](screenshots/home-morning.jpg) | ![Afternoon palette](screenshots/home-afternoon.jpg) | ![Night palette](screenshots/home-night.jpg) |

### Simple layout

A big clock and date (and weather when a location is set), with a large drifting sun or moon. Connected HDMI devices and your apps share the bottom row, with a divider between them.

| Morning | Afternoon | Night |
|---|---|---|
| ![Simple layout, morning](screenshots/simple-morning.jpg) | ![Simple layout, afternoon](screenshots/simple-afternoon.jpg) | ![Simple layout, night](screenshots/simple-night.jpg) |

**Devices first or apps first.** By default the devices come first, the *pinned* device gets the large tile, and Home opens on it, so one OK press switches to your console. Choose **Settings → More settings → Simple layout order → Apps, then devices** to put your apps first instead. Home then opens on your last-used app, and the devices follow the apps (the pinned one still leads them).

| Apps first: Home opens on your apps | Further along the same row: the devices |
|---|---|
| ![Simple layout with apps first](screenshots/simple-apps-first.jpg) | ![Simple layout with apps first, scrolled to the devices](screenshots/simple-apps-first-end.jpg) |

### Holidays

Each holiday brings its own palette, a scene in place of the sun or moon, a decoration across the top, falling or floating particles, a greeting and a countdown chip. The layout moves down a little to make room for the decoration.

**In motion** (Full layout hero, real speed):

| | | |
|---|---|---|
| ![Christmas, animated](screenshots/motion-christmas.gif)<br>Christmas | ![New Year, animated](screenshots/motion-newyear.gif)<br>New Year | ![Valentine’s Day, animated](screenshots/motion-valentine.gif)<br>Valentine’s Day |
| ![St. Patrick’s Day, animated](screenshots/motion-stpatricks.gif)<br>St. Patrick’s Day | ![Easter, animated](screenshots/motion-easter.gif)<br>Easter | ![Independence Day, animated](screenshots/motion-july4.gif)<br>Independence Day |
| ![Halloween, animated](screenshots/motion-halloween.gif)<br>Halloween | ![Thanksgiving, animated](screenshots/motion-thanksgiving.gif)<br>Thanksgiving | ![Birthday, animated](screenshots/motion-birthday.gif)<br>Birthday |

All motion uses `transform` and `opacity` only, pauses while an app is in front, and stops with Background motion off.

**Full and Simple layouts:**

| Holiday | Full layout | Simple layout |
|---|---|---|
| **Christmas**<br>Dec 1 – 26 | ![Christmas, Full layout](screenshots/christmas-full.jpg) | ![Christmas, Simple layout](screenshots/christmas-simple.jpg) |
| **New Year**<br>Dec 27 – Jan 2 | ![New Year, Full layout](screenshots/newyear-full.jpg) | ![New Year, Simple layout](screenshots/newyear-simple.jpg) |
| **Valentine’s Day**<br>Feb 7 – 14 | ![Valentine’s Day, Full layout](screenshots/valentine-full.jpg) | ![Valentine’s Day, Simple layout](screenshots/valentine-simple.jpg) |
| **St. Patrick’s Day**<br>Mar 14 – 17 | ![St. Patrick’s Day, Full layout](screenshots/stpatricks-full.jpg) | ![St. Patrick’s Day, Simple layout](screenshots/stpatricks-simple.jpg) |
| **Easter**<br>the week up to Easter Sunday | ![Easter, Full layout](screenshots/easter-full.jpg) | ![Easter, Simple layout](screenshots/easter-simple.jpg) |
| **Independence Day**<br>Jun 28 – Jul 4 | ![Independence Day, Full layout](screenshots/july4-full.jpg) | ![Independence Day, Simple layout](screenshots/july4-simple.jpg) |
| **Halloween**<br>Oct 1 – 31 | ![Halloween, Full layout](screenshots/halloween-full.jpg) | ![Halloween, Simple layout](screenshots/halloween-simple.jpg) |
| **Thanksgiving**<br>the week up to the 4th Thursday of November | ![Thanksgiving, Full layout](screenshots/thanksgiving-full.jpg) | ![Thanksgiving, Simple layout](screenshots/thanksgiving-simple.jpg) |

### Birthdays

On a saved birthday, Home switches to the birthday theme for the day ("Happy birthday, Alex!"), or just changes the greeting if you prefer. A countdown chip can appear from 3 days before.

| Full layout | Simple layout |
|---|---|
| ![Birthday theme, Full layout](screenshots/birthday-full.jpg) | ![Birthday theme, Simple layout](screenshots/birthday-simple.jpg) |

Birthdays are managed in **Settings → Birthdays**: a saved list with Edit and Remove, and a form for the name (on-screen keyboard), month and day, *theme all day* or *greeting only*, and the countdown. **‹ Back to Settings** (top right) or the remote's Back returns to Settings, and saves a birthday you've started.

![Settings → Birthdays](screenshots/birthdays.jpg)

### Settings

Layout cards, palette rows and the *Show on Home* switches, after the design mock-up. Everything applies straight away.

| Settings | Holidays and birthdays |
|---|---|
| ![Settings](screenshots/settings.jpg) | ![Holidays and birthdays settings](screenshots/settings-occasions.jpg) |

Under **More settings** there are the Home rows, pinned device, Simple layout order (devices or apps first), input visibility, weather location and units, the sunrise/sunset palette, remote battery, Recommended options, density, one switch per holiday, and **Preview a date** (see [Testing](#testing-other-dates)).

---

## Install on the TV

You need an LG webOS TV with [Glasshouse](https://github.com/rorygallagher2024/glasshouse) installed, on a release with the documented launcher API (version 2 storage).

**Quickest:** download `glasshouse-mcm-launcher.zip` from the [latest release](https://github.com/nando123abc/glasshouse-mcm-launcher/releases/latest), then follow step 3.

**Or build it yourself:**

1. Download or clone this repository.
2. Zip the launcher so `index.html` is at the root of the archive:

   ```sh
   zip -r mcm-tv-launcher.zip index.html styles.css launcher.js css js occasions fonts -x "*.DS_Store"
   ```

3. In Glasshouse, open the **Home** tab, choose **Custom** and upload the zip. Glasshouse finds `index.html` automatically.
4. Press Home on the remote.

Settings are saved through Glasshouse's storage, so they survive restarts and re-uploads. Apps, inputs and channels are opened only through `Glasshouse.open`, and LG's own Home through `Glasshouse.lgHome`.

### Remote keys

| Key | Action |
|---|---|
| Arrows | Move focus (or hover with the Magic Remote pointer) |
| OK | Open / select |
| Hold OK on an app | Move, add to favorites, or hide from Home |
| Back | Close a panel, then return to Home, then LG Home |
| Red / Yellow / Blue (if your remote has them) | Search / favorite the focused app / Settings |

---

## Preview in a desktop browser

Serve the folder with any static web server and open it:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Without Glasshouse (on localhost or a `file://` page), the launcher shows a clearly marked demo catalogue, and opening an app only shows a message. Use the arrow keys, Enter and Backspace/Escape. The layout is designed at 1920×1080 and scales to any window.

---

## Holidays and birthdays: how they work

| File | What it does |
|---|---|
| `js/occasions.js` | Holiday dates (Easter and Thanksgiving are calculated), picking today's occasion, greetings and countdown text, loading the artwork |
| `css/occasions.css` | One palette per occasion, layout room for the decoration, motion, and the Birthdays screen |
| `occasions/<id>.js` | The artwork for one occasion: the scene, the top decoration and the particle layer |
| `css/holiday.css` | Christmas (garland, snow, wreath, retro tree), generated in `launcher.js` |

**Which theme wins on a given day:**

1. A birthday set to *theme all day*.
2. Otherwise, the active holiday nearest its own day; ties go to the shorter window.
3. Then Christmas (Settings → Holiday theme: Auto = Dec 1–26, On, or Off).
4. Then the time-of-day palette.

Only today's artwork file is loaded, and it is removed again when the occasion ends. The artwork is drawn in 1080p design pixels and converted to the launcher's `rem` sizing when it loads. **Settings → Holidays and birthdays → Occasions: Off** turns off every holiday theme except Christmas; birthday greetings still show.

Birthdays are stored with the other settings as `birthdays: [{ name, month, day, mode: 'theme' | 'greeting', countdown }]`. Several birthdays on one day are joined ("Happy birthday, Alex & Sam!").

### Adding your own occasion

1. Add an entry to `OCCASIONS` in `js/occasions.js` with an `id`, a `name`, a `window(Y)` returning `[start, end, mainDay]`, and `greeting` / `chip` functions. Add an icon path (24×24 viewBox) to `ICONS`.
2. Add a `html.theme-occ-<id> { … }` palette to `css/occasions.css`, using the same variables as the others.
3. Create `occasions/<id>.js` that calls `window.mcmOccasionArt('<id>', { scene, deco, particles })` with HTML strings. The scene is 640×600, the decoration 1920×170, and the particle layer 1920×1080, all in design px. Use the `th-fall`, `th-rise`, `th-fly`, `th-firework`, `th-sway`, `th-tw`, `th-spin`, `th-bob` and `th-burst` classes for motion.

### Testing other dates

**Settings → More settings → Preview a date** steps through each holiday's day and each saved birthday. Home then shows that day's theme, greeting and chip, and the clock shows the previewed date. The preview isn't saved: choose *Off* or restart the launcher to return to today. For countdown chips (the days before an occasion), you can also change the TV's date under *General → System → Time & Date*. Turn automatic time back on afterwards, because streaming apps may refuse to play with a wrong clock.

---

## OLED care and motion

- Large, low-contrast background shapes drift on long loops, and the sun and moon move slowly across the hero.
- The whole interface shifts by up to 4 px over 8 minutes, so the clock, chips and labels never sit on the same pixels for long. This stays on even with background motion off.
- Motion uses `transform` and `opacity` only, so the TV's GPU handles it without re-running layout.
- All animation pauses while an app is in front of the launcher, and while the page is hidden.
- **Settings → Show on Home → Background motion: Off** stops the drifting shapes, the sun and moon, the holiday particles and the swaying, twinkling and spinning decorations.

---

## Project layout

```
index.html          entry page (Glasshouse finds it at the root of the zip)
styles.css          layout and components, in rem (1rem = 10 design px at 1080p)
launcher.js         catalogue, Home, Settings, focus, weather, themes (ES5, no dependencies)
css/theme.css       morning / afternoon / night / Christmas palettes as CSS variables
css/holiday.css     Christmas decorations
css/occasions.css   other holidays and birthdays
js/occasions.js     occasion dates, picking and artwork loading
occasions/          artwork for each occasion, loaded on demand
fonts/              Jost (SIL Open Font License)
screenshots/        images for this README (not needed on the TV)
```

---

## Compatibility

- Built for and tested on webOS 26 (LG C6), which renders web apps at 1920×1080. It uses CSS custom properties, so it needs webOS 5 or newer.
- JavaScript is plain ES5 with `-webkit-` prefixes in the CSS. No transpiling.
- Text is never smaller than 18 px at 1080p, and images are capped at 1920×1080.
- Recommended titles and LG film and series search use webOS system calls through `PalmServiceBridge`. These aren't part of the Glasshouse launcher API, so whether they work depends on the TV's permissions. Settings shows the result.

---

## Credits

- [Glasshouse](https://github.com/rorygallagher2024/glasshouse) provides the custom launcher API this runs on.
- [Jost](https://github.com/indestructible-type/Jost) by indestructible type\*, under the SIL Open Font License (`fonts/OFL.txt`).
- Weather data from [Open-Meteo](https://open-meteo.com).

Released under the [MIT License](LICENSE). The Jost font keeps its own license.

This is an independent project. It is not affiliated with or endorsed by LG Electronics or the Glasshouse project. LG and webOS are trademarks of LG Electronics.
