# Switchboard — multitasking stopwatch

A tiny static task timer for GitHub Pages. Only one task runs at a time; Space switches to the next unfrozen task.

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

Click a task to select it, or use the per-task freeze and delete controls. On touch devices, hold the floating orb to open quick actions, or drag it to reposition it.

## Behavior and data

- A newly added task starts immediately if no task is selected as active.
- Space cycles through unfrozen tasks in their list order. Frozen tasks are skipped.
- With only one unfrozen task, Space resumes it if paused; it does not pause a running task.
- Freezing or deleting the active task pauses it; choose another task or press Space to continue.
- Press `P` to pause or resume the active task.
- Timers are saved in this browser's `localStorage`. They are not synced between devices or browsers.
- The clock measures elapsed wall time while active. It continues across tab changes and normal browser backgrounding.
- Reset all times is confirmed before it clears accumulated time.
- The floating quick-action orb position is saved locally on the device.

No analytics, cookies, backend, or account required.
