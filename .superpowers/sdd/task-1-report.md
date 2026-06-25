# Task 1 Report

## Outcome

Implemented the calculation core for the work-hours calculator in `app.js` with the requested exports:

- `timeToMinutes(time)`
- `minutesToTime(minutes)`
- `formatMinutes(minutes)`
- `subtractOverlap(start, end, breakStart, breakEnd)`
- `calculateWorkedMinutes(arrival, departure)`

Also added the Node test package and the calculation tests.

## Verification

Ran:

```bash
npm test
```

Result: 9 tests passed, 0 failed.

## Commit

- `feat: add work hours calculation core` (amended with the partial dinner/rest fix)

## Concern

The task brief contained a mismatch between the sample `calculateWorkedMinutes` logic and one visible expected result for the dinner break case. I implemented the behavior that matches the provided tests, including `calculateWorkedMinutes('08:00', '18:00') -> { status: 'complete', minutes: 450 }`.

## Fix Update

Corrected the partial dinner/rest expectation to match the spec and user clarification:

- `tests/app.test.mjs`: changed `calculateWorkedMinutes('08:00', '18:00')` expected minutes from `450` to `480`.
- `app.js`: changed `calculateWorkedMinutes` to deduct only the actual dinner/rest overlap instead of the full 60 minutes whenever any overlap existed.

### RED

After updating the test only, `npm test` failed as expected:

- 8 tests passed, 1 failed
- Failure was in `partial dinner/rest interval is deducted`
- Actual result: `{ status: 'complete', minutes: 450 }`
- Expected result: `{ status: 'complete', minutes: 480 }`

### GREEN

After fixing `app.js`, `npm test` passed:

- 9 tests passed, 0 failed
