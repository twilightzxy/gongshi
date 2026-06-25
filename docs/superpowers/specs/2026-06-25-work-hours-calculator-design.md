# Work Hours Calculator Design

## Goal

Build a personal work-hours calculator as a static web app. The app helps the user record arrival and departure times for each weekday, calculate effective work time, and check whether the weekly total reaches 40 hours.

The first version targets single-user, phone-first usage. It must work without a backend and be deployable to GitHub Pages.

## Scope

In scope:

- Monday to Friday weekly time tracking.
- One arrival punch and one departure punch per workday.
- Manual time entry and editing.
- Buttons that fill the current local time for arrival or departure.
- Automatic local saving in the browser.
- JSON backup export and import.
- Weekly total calculation against a 40-hour target.
- Clear handling of incomplete or invalid entries.

Out of scope for the first version:

- Weekend tracking.
- Multi-device automatic sync.
- User accounts or login.
- Cloud database storage.
- Writing punch data back to GitHub.
- Payroll, leave, holiday, or overtime policy management.

## Work-Time Rules

Only Monday through Friday count toward the weekly total.

Each day has an arrival time and a departure time. If either value is missing, that day is incomplete and contributes 0 minutes to the weekly total.

If departure is earlier than arrival, that day is invalid and contributes 0 minutes to the weekly total.

The effective start time is the later of:

- The recorded arrival time.
- 08:00.

The following break intervals do not count as work time:

- Lunch: 12:00-13:30.
- Dinner/rest: 17:30-18:30.

Break deduction is based on overlap with the actual effective work interval. For example:

- 17:20 departure deducts no dinner/rest time.
- 18:00 departure deducts 30 minutes of dinner/rest time.
- 19:00 departure deducts the full 60 minutes of dinner/rest time.

The weekly target is 40 hours. The app shows whether the current week is under, equal to, or over that target.

## User Interface

The app is a phone-first single page. The first screen is the calculator itself, not a landing page.

The page has these sections:

- Week header: shows the current Monday-Friday date range and provides Previous Week, Current Week, and Next Week controls.
- Weekly summary: shows effective weekly total, 40:00 target, and remaining or excess time.
- Weekday entries: five rows for Monday through Friday. Each row shows date, weekday, arrival input, departure input, current-time arrival button, current-time departure button, and calculated daily effective time.
- Tools: Clear Current Week, Export Backup, and Import Backup.
- Status messages: shows validation and import/export feedback.

Time values are displayed as hours and minutes, such as 7:30, 39:45, and Remaining 0:15.

## Data Storage

Punch data is stored in browser localStorage. This keeps the app backend-free and compatible with GitHub Pages.

The first version assumes the user primarily punches from one phone and one browser. Data does not automatically sync across devices.

Data is keyed by date:

```json
{
  "2026-06-22": {
    "arrival": "08:03",
    "departure": "18:45"
  }
}
```

Export creates a JSON backup containing the stored entries and a schema version. Import fully validates the file before writing anything. After validation passes, imported entries are merged into existing entries, and imported dates overwrite existing entries for the same date. Invalid imports must not overwrite existing data or partially import records.

## Architecture

The app uses plain static web files:

- `index.html`: semantic page structure and controls.
- `styles.css`: responsive phone-first layout.
- `app.js`: state, calculations, localStorage, rendering, and import/export.
- `README.md`: local usage and GitHub Pages deployment instructions.

Core JavaScript functions:

- `getWeekDays(date)`: returns Monday-Friday dates for the selected week.
- `calculateWorkedMinutes(arrival, departure)`: returns daily effective minutes or an invalid/incomplete state.
- `subtractOverlap(start, end, breakStart, breakEnd)`: subtracts only the overlapping part of a break interval.
- `formatMinutes(minutes)`: formats minutes as `H:MM`.
- `loadEntries()` and `saveEntries(entries)`: read and write localStorage.
- `exportBackup(entries)` and `importBackup(file)`: handle backup operations.

The calculation functions should be independent from DOM code so they can be tested directly.

## Error Handling

Incomplete days show an incomplete state and do not affect the total.

Invalid days, such as departure earlier than arrival, show an error on that row and do not affect the total.

Import errors show a clear message and leave current data unchanged.

If localStorage is unavailable, the app should still calculate values for the current page session and show a warning that data cannot be persisted.

## Testing

Testing focuses on calculation correctness and data safety.

Required calculation scenarios:

- 07:45-17:30 starts at 08:00 and deducts lunch.
- 08:00-18:30 deducts lunch and the full dinner/rest interval.
- 08:00-18:00 deducts lunch and 30 minutes of dinner/rest.
- Times ending before 12:00 do not deduct lunch.
- Times crossing only part of lunch deduct only the overlap.
- Times ending before 17:30 do not deduct dinner/rest.
- Missing arrival or departure is incomplete.
- Departure earlier than arrival is invalid.

Manual browser checks:

- Current-time buttons fill the correct row and field.
- Edits persist after refresh.
- Week navigation shows independent saved entries.
- Exported JSON can be imported without losing valid data.
- The page remains usable on a phone-width viewport.

## Deployment

The app can be opened locally as a static file for development.

For hosted use, it can be deployed to GitHub Pages from the repository. Since the app stores punch data in the browser, GitHub Pages does not need a backend or database.

The README should explain the storage limitation: data is local to the browser and device unless exported and imported manually.
