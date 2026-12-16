# Slotwise

Appointment booking and scheduling for clinics and other appointment-based businesses.
Front end only: data lives in the browser (localStorage) behind an async repository layer,
so it can move to Supabase or an API without touching the screens.

![Slotwise dashboard](docs/screenshot-dashboard.png)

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

## Screens

| Route | Screen |
| ----- | ------ |
| `#/` | Dashboard: today's schedule, KPIs, online requests to approve, who is working, coming up |
| `#/calendar` | Day, week and month calendar with staff filter, drag to reschedule and an edit panel |
| `#/appointments` | Appointment Management: search, filters, sortable columns, bulk Confirm and Cancel, CSV export |
| `#/appointments/new` | Book an Appointment: four-step wizard (Service, Doctor, Date & Time, Confirm) |
| `#/patients/:id` | Patients (or Clients): searchable list and record with Overview, Appointments, Notes and Files |
| `#/staff` | Staff: working hours per weekday, services offered, this week's utilisation |
| `#/services` | Services: duration, buffer, colour, icon and who can deliver each one |
| `#/reports` | Reports & Analytics: totals with change against the previous period, volume, rates, utilisation |
| `#/settings` | Business details, opening hours, slot interval, default buffer, terminology, data tools |
| `#/book` | Public online booking page, no sidebar. Requests arrive as Pending |

Filters on the Appointments and Reports screens live in the URL, so a filtered view can be
bookmarked or shared. The booking wizard accepts `?service=`, `?staff=`, `?date=yyyy-MM-dd`,
`?time=HH:mm` and `?patient=`; clicking free time in the calendar uses these to start a booking.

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
    booking.ts          Booking wizard helpers: "Any available", day availability, matching people
    appointmentQuery.ts Search, filter, sort and paging for the appointments table
    ranges.ts           Named date ranges ("Last 14 days", "This month") shared by filters
    staff.ts            Weekly hours, appointments left outside new hours
    status.ts           Appointment status labels and allowed transitions
    dates.ts            en-GB formatting, Monday week start, 24-hour time helpers
  state/
    DataContext.tsx     Loads the dataset from the repository and exposes `mutate`
    Toasts.tsx          Toast notifications
  components/
    layout/             App shell: sidebar, page header, search, notifications
    ui/                 Buttons, panels, pills, dialogs, menus, tabs and other primitives
    calendar/           Time grid, month grid, mini calendar, edit panel
    booking/            Booking wizard and stepper
    patients/ staff/ services/   Forms for each record type
  pages/                One file per screen
```

Principles:

- **Screens never touch storage.** They read from `useDb()` and write through
  `mutate((repo) => repo.updateAppointment(...))`, which reloads the dataset afterwards.
- **Business rules are pure functions** in `src/lib`, with no React or storage imports,
  so they are unit tested directly and could run on a server unchanged.
- **Design tokens** live in `src/index.css` under `@theme` (colours, radii, the one shadow).
  Components use the tokens only, never hex values. See [Design](#design).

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
No Show are the exits. Check in is only offered from an hour before the start, and No Show only once
the appointment has started. Only a cancellation frees a slot; a no show still held the time.

The repository also refuses a new booking that clashes, as a backend would, in case two people
take the same slot at once.

### Booking

The wizard only ever lists times returned by `getAvailableSlots`, so every option is genuinely free,
buffers included. "Any available" merges the free times of everyone who offers the service and gives
the slot to whoever has the fewest booked minutes that day. The time is checked again on submit.
Online bookings (`#/book`) are created as Pending with source `online`, and someone who already has
a record is matched by email and date of birth instead of being duplicated.

### Reports

All numbers are computed from the appointments in `src/lib/reports.ts`; nothing is hard-coded.

- **Totals**: appointments starting in the range, by status. Each is compared with the period of the
  same length just before it. When that earlier period reaches back before the first appointment on
  record, the screen says so instead of showing a misleading change.
- **Cancellation rate**: cancelled divided by total, change shown in percentage points.
- **Utilisation**: booked minutes (not cancelled) divided by available minutes, where available
  minutes are each active person's working hours narrowed to the opening hours.
- **Volume** can be grouped by day, week (Monday start) or month, and has a table view.

The demo data follows the brief (about 180 appointments over nine weeks for five people), so
utilisation is low, around 10%. It reflects the data, not a fixed number.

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

## Design

A calm, light interface for people who use it all day. All colours are tokens in `src/index.css`.

- **Surfaces:** page `#F7F7F5`, white panels with a 1px `#E4E4E0` border, 8px corners on panels
  and 6px on buttons and inputs. No gradients or glows; only dialogs, menus and toasts have a
  soft neutral shadow.
- **Text:** `#1C1C1A` for main text and `#6B6B66` for secondary text, both above 4.5:1 on
  every surface. Figtree at regular and medium weights, semibold for headings, with tabular
  figures throughout so times and counts line up.
- **One accent**, teal `#0F766E` (hover `#115E59`), used only for primary buttons, links, the
  active nav item and the calendar's current-time line, plus the single data series in charts.
  Selection and focus use the main text colour instead.
- **Status colours** appear only in status badges: dark text on a 10% tint of the same colour.
- **Services** keep their saved colour names (`mint`, `lavender`, ...), which map to six muted
  tones shown as a 3px stripe on calendar tiles and service cards
  (`src/components/ui/serviceColor.ts`).

## Tests

`npm run test` runs Vitest in Node with the time zone fixed to Europe/London. Covered:

- slot generation: working hours, opening hours, buffers, slot interval, past times, days off,
  rescheduling an appointment, and the October clock change (`src/lib/scheduling.test.ts`);
- conflict detection: touching appointments, buffers, staff and patient clashes (`scheduling.test.ts`);
- utilisation and report totals, period comparison and volume buckets (`src/lib/reports.test.ts`);
- status rules, booking helpers, staff hours, table querying, form validation, CSV and the seed.

## Settings and your data

Settings covers the business name, opening hours, slot interval (default 15 minutes), the default
buffer for new services and the Patients or Clients wording, which every screen follows. The data
section exports everything as JSON, imports an export (validated with Zod, nothing changes if it is
invalid) and resets to fresh demo data.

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
