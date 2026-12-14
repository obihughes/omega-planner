# Component Documentation

## Daily Log

### DailyLogView (`components/dailyLog/DailyLogView.tsx`)
**Page:** `app/daily-log/page.tsx` (sidebar **Others** group)

Simple daily journal: one text entry per calendar day. Four tabs — **3-Week Grid**, **By Day of Week** (both use the same Weekly Overview–style bordered panel, `GridDay` columns, folder tabs, and blur-to-save textareas), **Logged Days** (`LoggedDaysView.tsx`: chronological, month-grouped list of only the days with saved entries — sourced from `allEntries`, so sparse/irregular logging is easy to review without paging through empty weeks; same blur-to-save editing, clearing a row's textarea deletes that day), and **Study Tracker** (embeds `StudyTracker` + `StudyTrackerProvider`; same component as `/study-tracker`). Journal state persists via `utils/dailyLogStorage.ts` (`omega-planner-daily-log-v1`). Uses `hooks/useDailyLog.ts`.

## Todo

### TodoView (`components/todo/TodoView.tsx`)
**Page:** `app/todo/page.tsx`

Minimal standalone checklist: add tasks, toggle done, remove items, clear completed. Active items appear before completed. Unchecked tasks keep a custom order (drag the grip to rearrange — the grip appears on row hover or keyboard focus; new items prepend to the top). Completed items are newest-first by `updatedAt` and are not draggable; unchecking restores the item to its previous slot among active tasks. Each row has a **Notes** button (`StickyNote` icon) that expands a per-item textarea below the row; collapsed by default, independent per item. The icon is hidden until row hover (or keyboard focus) unless the item already has notes, or the notes field is open. The title, count, add form, and Clear completed stay pinned; only the item list scrolls when it exceeds the remaining viewport (`overflow-y-auto`, `scrollbar-overlay`). State persists via `utils/todoStorage.ts` (`omega-planner-todo-v1`, schema 1.1). Uses `hooks/useTodo.ts` (`updateNotes`, `reorderActive`).

## Month board

### MonthBoard (`components/month-board/MonthBoard.tsx`)
**Page:** `app/month-board/page.tsx` (main sidebar, after Weekly Overview)

Month planning with three panels: **month picker** (12 months of the active year), **week selector** (4–5 weeks per month + Prev/Next), and **main content** (week goal column ~330px + a continuous Mon–Sun day scroller). Scrolling the days updates the week, month, and week goal from the day at the top; the pickers and Prev/Next scroll that week into view. More weeks mount as you approach either end of the list. **All week goals** stacks every week in the selected month (`MonthGoalsOverview`) so each week goal can be read and edited together; **Open days** returns to that week's day rows. The toggle is not persisted. Week goal notes use `AutosizeTextarea`. Uses `@dnd-kit` with custom collision handling; note bodies use `onPointerDownCapture` stopPropagation. State persists via `MonthBoardStorage` (schema v2.0, weeks keyed by Monday date). Date helpers in `utils/monthBoardDates.ts`.
- **Calendar overlay:** Each day row lists events and periods from `useCalendarData()` (`data`, the raw `omega-calendar-data` store). A period appears on every day from its start through its end. Chips use the item color and `getContrastColor`, are not part of month-board drag-and-drop, and link to `/calendar?view=monthly`. Events already marked as primary-goal overlays are skipped.
- **Primary goals:** Each day row lists Weekly Overview goals with `goalType: 'primary'` for that date, loaded with `useWeeklyGoals` for every week mounted in the day scroller. Chips use `getGoalColorScheme`, are not part of month-board drag-and-drop, and link to `/weekly-overview`. Edits stay in weekly-goals storage (`omega-planner-weekly-goals-v1`); the row updates when that storage changes.

## Visualizer Components

### FiveYearVisualizer (`components/visualizer/FiveYearVisualizer.tsx`)
**Location**: `components/visualizer/FiveYearVisualizer.tsx`
**Page**: `app/visualizer/page.tsx` (sidebar **Others** group, after Text Documents)

A 5-year high-level visualizer for long-term planning.
- **5-Year Grid**: Displays 5 years vertically, with months horizontally.
- **Lanes**: 3 fixed-height lanes per year (216px total height, ~72px/lane) to stack overlapping periods.
- **Interaction**: 
  - Add/Edit/Delete periods via `PeriodModal`.
  - **Drag-to-Create**: Click and drag across months to define a date range for a new period.
  - Click any empty grid cell to add a new interval starting from that month.
- **Visuals**:
  - Items are rendered as **individual blocks** inside each month box (one block per month).
  - Multi-line text support (up to 3 lines) with `line-clamp-3`.
  - **No word splitting**: Words are kept whole (`break-normal`).
  - **Horizontal year labels** for better readability.
  - **Rounded edges**: `rounded-xl` for softer look.
  - **Theming**: Uses app design-system tokens (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `primary`, `muted`) so the visualizer matches Calendar and Navigation in both light and dark modes.
  - **Styles**: Foreground text for headers; current month highlighted with `primary`; period blocks use user-selected colors with white text.
  - **Current date line**: A vertical `primary` line marks today’s position within the year row for the current calendar year (day-accurate across month columns, not fixed at month center). A top dot, soft glow, and date tooltip identify the line. The current month header and cells use `ring-2 ring-inset ring-primary` plus a light `bg-primary/10` tint; the header includes a day-aligned tick. Period blocks render above the line so titles stay readable.
- **Navigation**: Navigate previous/next 5-year blocks.

### PeriodModal (`components/calendar/PeriodModal.tsx`)
Modal for creating and editing calendar periods. Supports pre-filling both start and end dates.

### EventModal (`components/calendar/EventModal.tsx`)
Modal for creating and editing calendar events.

### YearCalendar (`components/calendar/YearCalendar.tsx`)
Full year calendar view. Auto-scrolls to the current month (or January when viewing other years) after deferred month grids have mounted. Events are looked up via `eventsByMonth` then grouped by date key. Day cells are memoized. Off-screen months start as height placeholders and mount on the next animation frame.
- **Primary goals**: events with `readOnly: true` (Weekly Overview primary goals, merged in by `app/calendar/page.tsx`). Eraser mode skips them. The details modal hides Edit and Delete for them, and the day details list hides their delete button.

### MonthlyCalendar (`components/calendar/MonthlyCalendar.tsx`)
Monthly calendar view (12-month vertical layout). Indexes events by local date key (`YYYY-MM-DD`) instead of filtering the full list per cell. Memoized `DayCell`. Mounts the current (or `initialDate`) month immediately and the other 11 after `requestAnimationFrame`, then `scrollIntoView`s the target month.
- **Primary goals**: events with `readOnly: true` show a target icon. Clicking one navigates to `/weekly-overview` instead of opening `EventModal`, since the goal is edited there.

### MonthlyTimelineView (`components/calendar/MonthlyTimelineView.tsx`)
URL-only `/calendar?view=timeline`. Receives `calendarData` from the page (does not call `useCalendarData` itself). Loaded through `TimelineViewWrapper`, which owns `useDailyPlanner`.

### WeeklyGoalsCalendarView (`components/calendar/WeeklyGoalsCalendarView.tsx`)
Legacy 4-week weekly goals grid (still available if embedded elsewhere). Primary weekly planning UI is now Weekly Overview at `/weekly-overview`.
- **Toolbar**: Compact header with week navigation and Open Notes only (no title or helper text).
- **Week nav label**: Center button shows **This week** / **Next week** / **Previous week** / **In 2 weeks** based on `weekOffset`; click returns to the current week. The page opens on the previous week (see `useGoalHierarchy`); prev/next step by date, so week tabs that straddle a month boundary don't produce no-op clicks.
- **Day grid panel**: `bg-background` bordered container wrapping the 7-column grid.
- **Shared data**: Uses `hooks/useWeeklyGoals.ts` and `components/weekly-goals/*`; day goals sync with Weekly Overview.

### Shared Weekly Goals (`components/weekly-goals/`)
Reusable weekly goal UI and colors used by Weekly Overview and legacy Calendar weekly view.
- **`goalColors.ts`** — Color palette for goal cards. Also `GOAL_COLOR_HEX` and `getGoalColorHex()` map goal color names to hex (used for calendar events).
- **`GoalItem.tsx`** — Draggable goal card with checkbox, edit modal trigger, notes display.
- **`GoalEditModal.tsx`** — Edit title, type (primary/supporting), color, notes; delete. Rendered through `createPortal` into `document.body` so its `z-[1000]` overlay is not trapped by ancestor stacking contexts (such as `opacity` on preview columns).
- **`WeeklyGoalsAddForm.tsx`** — Inline add form with color picker and goal type toggle.
- **`WeeklyGoalsDayColumn.tsx`** — Full day column with events, goals, drag/drop, and add form.
- **Storage**: `utils/goalsStorage.ts` (`omega-planner-weekly-goals-v1`), via `hooks/useWeeklyGoals.ts`.

### Weekly Overview (`components/goal-hierarchy/GoalHierarchyView.tsx`)
**Page:** `app/weekly-overview/page.tsx`

Multi-level planning: a single collapsible **Month & Week Goals** section (month selector, month goal, and week goal together; collapse state stored in `localStorage` as `weekly-overview-goals-collapsed`), then a unified week panel (folder-style Week 1–5 tabs, week navigation, Open Notes, plus a three-row 7-column weekly goals grid: selected week, next week, and two weeks ahead). Preview weeks are muted; day cards use Daily Log–style height. Week nav center button shows **This week** / **Next week** / **Previous week** / **In 2 weeks** via `getWeekOffsetLabel`. Day goals use shared `WeeklyGoalsDayColumn` and storage. Legacy `/goal-hierarchy` redirects to this page.

### ChecklistSidebar (`components/calendar/ChecklistSidebar.tsx`)
Weekly notes checklist panel. Rendered only when opened via "Open Notes" in Weekly Overview.
- **Props**: `onClose?: () => void` – optional callback to hide the panel.
- **Storage**: LocalStorage key `omega-planner-weekly-sidebar`.

## Study Tracker Components

### StudyTracker (`components/study-tracker/StudyTracker.tsx`)
**Pages**: `app/study-tracker/page.tsx` (sidebar **Others** group), embedded as a tab on `/daily-log`, and still available via `/calendar?view=weekly-goals` inline switch.

Study planner with weekly view only: 2-week grid of day cards with tasks. Header matches Weekly Overview for consistent spacing when switching views.
- **View toggle**: Switch between Weekly and Monthly views.
- **Subject management**: Add subjects from header; edit/remove via task edit modal.
- **Storage**: LocalStorage via `utils/studyStorage.ts` (`omega-planner-study-v1`).

### StudyWeeklyView (`components/study-tracker/StudyWeeklyView.tsx`)
2-week grid of day cards (Mon–Sun × 2 rows). Each card: weekday, date, add button, study tasks with subject color, checkbox, edit. Supports drag-and-drop between days.

### StudyTaskItem (`components/study-tracker/StudyTaskItem.tsx`)
Reusable task card: subject-colored block, title, checkbox, edit modal, delete.

### StudySubjectRow (`components/study-tracker/StudySubjectRow.tsx`)
Legacy: one subject row with editable name and 7 day cells. Retired from main layout.

### StudyCell (`components/study-tracker/StudyCell.tsx`)
Legacy: inline-editable cell for topics. Retired from main layout.

## Subjects Components

### SubjectsPage (`components/subjects/SubjectsPage.tsx`)
**Page**: `app/subjects/page.tsx` (sidebar **Others** group, `/subjects`).

Two-column page for listing topics to cover per subject. Completely separate from Study Tracker (own types and storage).
- **Hook**: `hooks/useSubjectsManager.ts` (loads after mount; keeps the selected subject, falls back to the first one when it is deleted).
- **Storage**: LocalStorage via `utils/subjectsStorage.ts` (`omega-planner-subjects-v1`, shape `{ subjects, topics }`). Deleting a subject deletes its topics.

### SubjectsList (`components/subjects/SubjectsList.tsx`)
Left column. Click to select; **+** adds a subject (Enter to save, Esc to cancel). Hover shows rename/color edit and delete. Each row shows completed/total topics.

### TopicsPanel (`components/subjects/TopicsPanel.tsx`)
Right column for the selected subject: progress bar, quick-add input (Enter), **Detailed** button (opens `TopicForm`), status filter (All / Not started / In progress / Completed). Clicking a topic's status icon cycles Not started → In progress → Completed; clicking the title opens the edit form. Notes preview shows two lines.

### TopicForm (`components/subjects/TopicForm.tsx`)
Dialog for creating or editing a topic: title, status, notes.

### SubjectColorPicker (`components/subjects/SubjectColorPicker.tsx`)
Color dot picker plus `SUBJECT_COLOR_CLASSES` / `subjectColorClass` for Tailwind background classes.
