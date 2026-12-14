# Slotwise

Appointment booking and scheduling for clinics and other appointment-based businesses.
Front end only: data lives in the browser (localStorage) behind an async repository layer,
so it can move to Supabase or an API without touching the screens.

![Design reference](docs/design-reference.png)

## Setup

Requires Node 20 or later.

```bash
npm install
npm run dev        # http://localhost:5173
```

The first load generates a demo clinic: 5 staff, 6 services, 40 fictional UK patients and about
180 appointments spread over the past 6 weeks and the next 3 weeks. Dates are relative to today,
so the diary always looks live. Untouched demo data refreshes itself each day; once you change
anything, your data is kept.

## Scripts

| Script               | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `npm run dev`        | Start the Vite dev server                            |
| `npm run build`      | Type-check (`tsc -b`) and build to `dist/`           |
| `npm run preview`    | Serve the production build locally                   |
| `npm run test`       | Run the Vitest suite once                            |
| `npm run test:watch` | Run Vitest in watch mode                             |
| `npm run typecheck`  | Type-check only                                      |

## Stack

Vite, React 19, TypeScript (strict), React Router (`HashRouter`), Tailwind CSS v4, Zod,
date-fns, Recharts, dnd-kit, lucide-react. The calendar grid is hand-built.

## Architecture

```
src/
  types.ts              Domain model: Staff, Service, Patient, Appointment, Settings
  data/
    repo.ts             Repository interface + LocalStorageRepository (the only data access)
    seed.ts             Deterministic demo data generator (fixed seed, dates relative to today)
    schema.ts           Zod schemas for persisted data and imports
    rng.ts              Small seeded PRNG
  lib/
    scheduling.ts       Pure rules: available slots, conflicts, booking validation
    reports.ts          Pure report maths: totals, period comparison, utilisation, volume
    status.ts           Appointment status labels and allowed transitions
    dates.ts            en-GB formatting, Monday week start, 24-hour time helpers
  state/
    DataContext.tsx     Loads the dataset from the repository and exposes `mutate`
    Toasts.tsx          Toast notifications
  components/
    layout/             App shell: sidebar, page header, search, notifications
    ui/                 Buttons, panels, pills, dialogs and other primitives
  pages/                One file per screen
```

Principles:

- **Screens never touch storage.** They read from `useDb()` and write through
  `mutate((repo) => repo.updateAppointment(...))`, which reloads the dataset afterwards.
- **Business rules are pure functions** in `src/lib`, with no React or storage imports,
  so they are unit tested directly and could run on a server unchanged.
- **Design tokens** live in `src/index.css` under `@theme` (colours, radii, shadows).

### Scheduling rules

`getAvailableSlots(staff, service, date, ctx)` offers a start time when:

- the staff member is active, offers the service and works that day;
- the slot sits inside both their working hours and the business opening hours;
- the appointment plus the service buffer does not overlap any existing appointment plus its buffer
  (cancelled appointments free their slot);
- it falls on the slot interval grid (Settings, default 15 minutes) and is not in the past.

`findConflicts` / `hasConflict` check a proposed booking against the others: same staff member with
overlapping time including buffers, or the same patient booked elsewhere at the same time.

Status flow: Pending, then Scheduled or Confirmed, then In Progress, then Completed. Cancelled and
No Show are the exits. Utilisation is booked minutes divided by available working minutes.

### Calendar

The calendar grid is hand-built (`src/components/calendar`). Its state lives in the URL
(`#/calendar?view=week&date=2026-12-14&appointment=apt_0041`), so views can be linked and
bookmarked. Overlapping appointments are laid out side by side by `layoutColumn` in
`src/lib/calendarLayout.ts`.

- **Day view** shows one column per staff member; dragging sideways moves the appointment to
  another person. **Week view** shows one column per day. **Month view** moves the date and keeps the time.
- Drags snap to the slot interval. While dragging, the tile turns green or red and the reason
  for a red drop is shown at the bottom of the screen. Every drop is checked with
  `validateBooking`, the same rules as booking. A successful move can be undone from the toast.
- Keyboard: focus a tile, press Enter to edit, or Space to pick it up, the arrow keys to move by one
  slot or column, Space to drop and Escape to cancel.
- Export downloads the appointments in the current view, with the current filters, as CSV.

## Swapping the data layer

Everything goes through the `Repository` interface in `src/data/repo.ts`. To move to Supabase or a
REST API:

1. Write a class that implements `Repository`, for example `SupabaseRepository`, mapping each
   method to your tables or endpoints. Keep returning the shapes in `src/types.ts`.
2. Change the last line of `src/data/repo.ts`:

   ```ts
   export const repo: Repository = new SupabaseRepository(client)
   ```

3. Nothing else changes. `DataProvider` calls `repo.load()` on start and after every write.

`load()` returns the whole dataset, which suits a single clinic. For a larger dataset, page
`listAppointments({ from, to, staffIds })` per visible range and load lookups (staff, services)
separately. Validation that matters for integrity, such as conflict checks, should also run on
the server; the functions in `src/lib/scheduling.ts` can be reused there as they are.

## Deploying

GitHub Pages: the Vite `base` is `/Slotwise/` for production builds (see `vite.config.ts`).
`.github/workflows/deploy.yml` runs the tests, builds and publishes to
https://raman365.github.io/Slotwise/ on every push to `main` (and to the current development
branch while the app is being built). In the repository settings, Pages must use
**GitHub Actions** as its source.

The app uses `HashRouter`, so deep links such as `/Slotwise/#/book` work on Pages without a
404 fallback.
