# WorkoutTracker

## Run
Open `index.html`, or (recommended) run `python -m http.server 8000` in this folder and visit http://localhost:8000.
Browser data is tied to the address: opening the app a different way (another folder, port or domain) shows
separate, empty data. To move data: Settings > Export Backup, then Import Backup at the new address.
If you already have data, export is only available in this new version, so replace the files **in the same
folder / same address** you use now, then export right away.

## Changes (Phase 1: data safety)
- The unfinished workout is saved after every change; Resume, Restart or Discard it from the home screen.
- Starting a new workout never replaces an unfinished one.
- Optional "Reps done" and "Weight" boxes, saved per set.
- Every finished workout is kept in a detailed log, including several on one day.
- Export/Import Backup (JSON, version 1) with validation, confirmation and rollback.
- Damaged saved data is copied aside instead of overwritten; failed saves show a warning.
- A second open tab can no longer silently overwrite newer data.
- Fixed: damaged programs replaced by the sample; crash on malformed data; second workout on a day
  replacing the first; sideways scrolling on 320px screens.
- New files: js/storage.js, js/session.js, js/backup.js.

## Limitations
- Data stays in one browser on one device. No cloud sync. Clearing site data deletes it.
- Workouts finished before this update only have date and program name (no sets, reps or weight).
- The calendar and streak still show one program name per day (the latest). The log keeps all of them.
- Reps and weights are stored but not yet shown in a history or statistics screen (Phase 3).
- Saved data stays in localStorage (small text); only the custom sound uses IndexedDB.
- Time while the app was closed is left out of workout duration (measured from the last save).

## Testing report (headless Chromium on Linux)
`python tests/test.py` : 33/33 passed. `python tests/regression.py` : 12/12 passed.
(Needs `pip install playwright` and `playwright install chromium`.)
Screen widths 320, 390, 768, 1366 and 1920 px were checked for sideways scrolling on home, workout and settings.

Not tested: real phones, Safari/iOS, Firefox, audible sound, real vibration, screen wake lock,
closing the whole browser application, and a real full disk (the storage-full error was simulated).
Offline/PWA is not built yet (Phase 5 of the priorities).

## Next
Phase 2: pause/skip/previous/next/finish controls, completion summary, exercise types and notes, timer work.
