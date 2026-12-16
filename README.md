# Switchboard — multitasking stopwatch

A tiny static task timer for GitHub Pages. Only one task runs at a time; Space pauses it and moves to the next unfrozen task.

## Files

- `index.html` — page structure
- `styles.css` — minimalist dark UI
- `app.js` — timer logic, shortcuts, and local persistence
- `README.md` — this guide

## Run locally

Open `index.html` in a modern browser. No build step, server, dependencies, or API keys are required.

## Publish with GitHub Pages

This repository is configured to publish the `main` branch from its root directory. Once deployment finishes, open the Pages URL in the repository's **Settings → Pages** section.

The site is static and uses relative asset paths, so it works from a GitHub Pages project URL such as `https://username.github.io/switchboard/`.

## Controls

| Key | Action |
|---|---|
| `Space` | Pause current task and switch to next unfrozen task |
| `Enter` | Open add-task field; press Enter again to add |
| `Delete` / `Backspace` | Delete selected task |
| `U` | Undo last deletion |
| `F` | Freeze / unfreeze selected task |
| `P` | Pause / resume |
| `↑` / `↓` | Select previous / next task |
| `Esc` | Close add field or dialog |

You can also click a task to select it, double-click it to start it, or use the per-task freeze and delete controls.

## Behavior and data

- A newly added task starts immediately if no task is currently running.
- Space cycles through unfrozen tasks in their list order. Frozen tasks are skipped.
- With only one unfrozen task, Space toggles it between running and paused.
- Freezing the active task pauses it and starts the next unfrozen task, if one exists.
- Deleting the active task starts the next available unfrozen task.
- Timers are saved in this browser's `localStorage`. They are not synced between devices or browsers.
- The clock measures elapsed wall time while active. It continues across tab changes and normal browser backgrounding.
- Reset all times is confirmed before it clears accumulated time.

No analytics, cookies, backend, or account required.
