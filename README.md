# PomoLife

An offline desktop Pomodoro timer with a task list and focus reports, built with [Neutralinojs](https://neutralino.js.org).

## Features
- Pomodoro, short break and long break timers, with optional auto-start
- Tasks with estimates, notes, projects, templates and an estimated finish time
- Weekly and per-project reports, CSV export
- Alarm and ticking sounds, notifications, custom colours

## Install on Linux
Install WebKitGTK (Ubuntu/Debian: `sudo apt install libwebkit2gtk-4.1-0 libnotify-bin`), then run `bash install.sh` from the extracted package.

## Build from source
    bash build.sh

This downloads the Neutralinojs runtime and creates the Linux and Windows packages in `dist/`.

## Layout
- `resources/` - the app (HTML, CSS, JavaScript)
- `neutralino.config.json` - window and permission settings
- `installers/` - install scripts and the Windows icon

`resources/neutralino.js` is the Neutralinojs client library (MIT licence).
