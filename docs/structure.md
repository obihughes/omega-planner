# Project Structure

This document provides an overview of the project's directory structure and the purpose of each major component.

## Root Directory
The root directory contains configuration files and the main project structure:

### Configuration Files
- `next.config.js` - Next.js configuration
- `tsconfig.json` - TypeScript configuration
- `tailwind.config.js` - Tailwind CSS configuration
- `postcss.config.js` - PostCSS configuration
- `.env` - Environment variables
- `package.json` - Project dependencies and scripts
- `next-env.d.ts` - Next.js TypeScript declarations

### Main Directories

#### `/app`
Contains the Next.js 13+ app router pages and layouts. This is where the main application routes and page components are defined.
App icon (favicon) is file-based: `app/icon.svg`. Replace this file to change the browser tab icon.

#### `/components`
Reusable React components used throughout the application. These components are organized by feature or functionality.
Current notable feature folders include:
- `components/planner` – Daily/Weekly scheduling (Weekly View left column opens a per-day goals popover via `WeeklyDayGoalsPopover.tsx`; read-only class schedule overlay via `WeeklyClassBlock.tsx` and `hooks/useClassScheduleOverlay.ts`)
- `components/documents` – Text canvas editor
- `components/calendar` – Calendars and modals (Month/Year/Timeline views show read-only primary weekly goals via `hooks/useMergedCalendarEvents.ts`, which builds on `hooks/usePrimaryGoalCalendarEvents.ts`)
- `components/meals` – Meals list and ingredient management
- `components/study-tracker` – Study Planner (weekly day cards with tasks, monthly calendar with subject filter)
- `components/subjects` – Subjects page (two-column: subjects list + topics with status and notes; separate from Study Tracker)
- `components/goal-hierarchy` – Weekly Overview UI (collapsible month + week goal summaries; unified week panel with folder-style Week 1–5 tabs, dynamic week nav label, Open Notes; day grid is three 7-column rows — selected week Mon–Sun + next week + two weeks ahead; daily goals use shared Weekly Goals storage and `WeeklyGoalsDayColumn`)
- `components/month-board` – Month board (month/week pickers, continuous day scroller with week goal following the top day, All week goals overview for the selected month, read-only calendar events/periods and Weekly Overview primary goals on each day)
- `components/todo` – Minimal standalone todo checklist with expandable per-item notes and drag-to-reorder active items
- `components/dailyLog` – Daily log (one entry per day; weekly, day-of-week, and logged-days list views, plus a Study Tracker tab)
- `components/ui` – Shared UI primitives (layout, inputs, tabs, etc.)

#### `/lib`
Core library code and utilities that are fundamental to the application's functionality. This includes database configurations, authentication setup, and other core services.

- `lib/appHierarchy.ts` — Curated product-to-code tree for the **App Map** page (`/app-map`). Update when adding routes or major features.

#### `/utils`
Helper functions, custom hooks, and utility functions that are used across different parts of the application.
Includes storage helpers like:
- `utils/mealsStorage.ts` – Meals local storage (migrates legacy recipes on first load)
- `utils/studyStorage.ts` – Study Planner (subjects, study tasks) local storage
- `utils/subjectsStorage.ts` – Subjects page (subjects, topics) local storage (`omega-planner-subjects-v1`)
- `utils/todoStorage.ts` – Minimal todo list local storage (schema 1.1; array order is the active-item order)
- `utils/dailyLogStorage.ts` – Daily log local storage (`omega-planner-daily-log-v1`)
- `utils/monthBoardStorage.ts` – Month board local storage (schema v2.0)
- `utils/monthBoardDates.ts` – Month board month/week date helpers

#### `/docs`
Project documentation including setup guides, component documentation, and development guidelines.

Additional feature routes in `/app` include:
- `app/meals` — Meals page (meal names and ingredients); sidebar **Others** group, or `/meals`. Legacy `/recipes` redirects to `/meals`.
- `app/study-tracker` — Study Planner (weekly view with day cards + tasks); sidebar **Others** group, `/study-tracker`, or Daily Log Study Tracker tab (also embeddable in Calendar weekly view)
- `app/subjects` — Subjects page (subjects on the left, topics to cover with status + notes on the right); sidebar **Others** group or `/subjects`
- `app/month-board` — Month board (month/week pickers, continuous day scroller, week goal, All week goals overview, calendar events/periods and primary goals); main sidebar nav (after Weekly Overview) or `/month-board`
- App launch (`/`) — redirects to **Weekly Overview** (`/weekly-overview`); advanced planner week/month views remain at `/?view=weekly` and `/?view=monthly`
- Daily Planner **Daily** view (`/class-schedule?showDailyTasks=true`) — ClassSchedule Daily Tasks mode; **Advanced** opens `/?view=monthly`
- Daily Planner **Week** view (`/?view=weekly`) — sidebar **Daily Planner** group, under **Daily**. Class Schedule has no sidebar entry; use the **Classes | Daily Tasks** toggle on the Daily page
- `app/weekly-overview` — Weekly Overview (monthly / weekly / daily goals); main sidebar nav. Legacy `/goal-hierarchy` redirects here.
- `app/visualizer` — 5-Year Visualizer; sidebar **Others** group (after Text Documents)
- `app/documents` — Text Documents; sidebar **Others** group
- `app/app-map` — In-app code hierarchy reference (Settings → App Map); data in `lib/appHierarchy.ts`
- `app/todo` — Minimal todo checklist (main sidebar nav)
- `app/daily-log` — Daily log (one text entry per day; compare same weekday across weeks, browse by week, review only logged days in a month-grouped list, or open Study Tracker; sidebar **Others** group)

#### `/planner-backup`
Backup files for the planner functionality.

### Generated Directories

#### `/node_modules`
Contains all npm dependencies (not tracked in version control).

#### `/.next`
Next.js build output directory (not tracked in version control).

## Best Practices
1. New components should be added to the `/components` directory
2. Utility functions should be placed in `/utils`
3. Core functionality should be added to `/lib`
4. New pages should be created in the `/app` directory following Next.js 13+ conventions
5. Keep documentation up to date in the `/docs` directory

## File Organization
- Components should be organized by feature or functionality
- Each component should have its own directory if it requires multiple files
- Utility functions should be grouped by purpose
- Configuration files should remain in the root directory 
