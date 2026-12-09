# Daily Planner Components

This directory contains all components related to the daily planning functionality.

## Core Components

### DailyPlanner
**File**: `DailyPlanner.tsx`
**Purpose**: Main orchestrating component with page-level view mode navigation

**Features:**
- **Page-Level View Modes**: Advanced scheduling layout (sidebar + timeline) and optional weekly overview
  - **Advanced Daily View** (`viewMode === 'monthly'`): `MergedDailyView` with scheduling sidebar + full timeline panels. Opened from sidebar Daily → **Advanced**, or `/?view=monthly`. Sidebar **Daily** itself is ClassSchedule Daily Tasks (`/class-schedule?showDailyTasks=true`).
  - **Weekly View** (`viewMode === 'weekly'`): Weekly overview of scheduled and inbox tasks (sidebar: Daily Planner → Week, or `/?view=weekly`)
- Timeline visualization across 4 periods (night, morning, afternoon, evening)
- Dual-day view with independent navigation
- Task management (create, edit, delete, move, resize)
- Drag and drop functionality between time slots and days
- Copy a timeline task into that day's unscheduled pool (`copyTaskToPool`); drag the copy onto the timeline to place it. Edit-modal **Copy** still enters click-to-paste mode (`startCopy` / `handleDropCopy`) for placing a duplicate at a chosen time.
- **Per-panel view toggle**: Each day panel (top and bottom) has a Tasks | Class toggle to switch between scheduled tasks for that date and the recurring class schedule for that weekday. Class schedule view is read-only (view notes only; edit via Class Schedule page).
- **Import Classes**: Quick action on each day panel copies that weekday's recurring class schedule into the planner timeline for the viewed date, with conflict resolution when times overlap.
- **Plan Day**: Floating button opens a quick-entry modal to batch-add unscheduled tasks for the viewed day into the pool/pinned bar; tasks can then be dragged onto the timeline.

### QuickPlanDayModal
**File**: `modals/QuickPlanDayModal.tsx`
**Purpose**: Fast batch task entry for the current viewed day

**Features:**
- Text input with Enter-to-add (input clears after each task)
- Live list of draft tasks in the modal with per-task delete and clear-all
- On Done, Escape, or backdrop close: tasks are added to the date-specific pool via `addPoolTasksForDate` and the pool bar expands
- Cancel discards draft tasks without saving

### MergedDailyView
**File**: `MergedDailyView.tsx`
**Purpose**: Default daily planner layout combining sidebar + full daily timeline panels

**Features:**
- Left: `SchedulingSidebar` (collapsible calendar + inbox, bulk-actions popover)
- Right: Full daily view content (events, pool/pinned bar, dual day panels)
- **Viewport fill**: Uses `flex-1 min-h-0` to expand to available height from the page shell
- **Edge scrollbar**: Right panel uses `overflow-y-scroll` with `.scrollbar-overlay` and no right padding so the scrollbar sits flush with the screen edge
- Calendar selection drives `topDayOffset` for the top day panel
- **Responsive timeline scale**: `ResizeObserver` on the content panel computes `pixelsPerHour` and `columnHeightPx` from available width (6 hours per period) and passes them to `DailyPlanner` via render props so drag/resize stay aligned; scale updates are paused during active drag/resize

### SchedulingSidebar
**File**: `SchedulingSidebar.tsx`
**Purpose**: Left sidebar for the default daily planner view

**Features:**
- Mini month calendar with task indicators
- Inbox for unscheduled pool tasks (drag to calendar or timeline)
- Entire left sidebar is collapsible (calendar + inbox) via the panel-hide button in the Calendar header; collapsed state is a thin rail with an expand control
- Preference persists in `localStorage` (`daily-planner-scheduling-sidebar-collapsed`)
- Bulk-actions popover: Delete Mode, Clear Day, Apply/Replace Saved Day
- Fixed expanded width `w-72` (288px); collapsed rail is `w-9` (36px) so the timeline can use the extra space

### WeeklyView
**File**: `WeeklyView.tsx`
**Purpose**: Weekly timeline overview (sidebar: Daily Planner → Week, or `/?view=weekly`)

**Features:**
- Weekly overview showing scheduled and inbox tasks
- Lazy day loading: starts with 10 days; an `IntersectionObserver` sentinel at the bottom of the rows appends 7 days at a time, capped at 100 total (`MAX_DAYS_TO_DISPLAY`). Extra same-day-view weeks are appended forward in time.
- Task time range: when the card is at least 36px tall and wider than 70px, `WeeklyTaskCard` shows the `start - end` range under the name (10px, 80% opacity, truncated), matching the class blocks. `TaskCard` (daily views) shows `start - end · duration` in place of the duration alone.
- Narrow blocks use width-aware font sizing and single-dot truncation (`.` instead of `...`) so short-duration tasks show more of the title
- Separate sections for scheduled tasks and inbox tasks per day
- Dual timeline headers (top and bottom) for easy time tracking
- Space-efficient row layout
- Fill-width timeline: hour width (`pixelsPerHour`) is measured from the container with a `ResizeObserver`, so the 12-hour AM/PM rows span the full width. Minimum 80px per hour (`WEEKLY_MIN_PIXELS_PER_HOUR`) keeps horizontal scrolling on narrow windows.
- Drag to extend: a handle on the right edge of each task (`WeeklyTaskCard` `onResizeStart`) changes its duration in 15-minute steps. Preview is local state in `WeeklyView` (`resizeState`); the change is committed via `handleUpdateTask` on pointer-up. Escape or blur cancels. Stops at the next task on the same day (`resolveCollisionsForResize`). The handle is only on the segment containing the task's end, so a task crossing 12 PM resizes from its PM segment.
- **Class schedule overlay**: Recurring classes from `/class-schedule` are drawn on each day row as dulled, read-only blocks (`WeeklyClassBlock`) behind planner tasks. Toolbar **Show Classes** / **Hide Classes** toggles them; the choice persists in `omega-planner-weekly-show-classes`. Blocks ignore pointer events, so double-click-to-create and task drag/resize are unaffected. Classes are not merged into the task list or stats.
- **Day notes layer**: Toolbar **Day Notes** toggle shows a semi-transparent text overlay on each day's timeline for free-form notes. Persisted via `utils/dayNotesStorage.ts` (`daily-planner-day-notes-v1`).
- **Left events column**: shows calendar events and primary Weekly Overview goals (`useMergedCalendarEvents`). Primary goals render with a star and no clock time. Clicking anywhere in the cell (including "+N more", or "+ goals" on empty days) opens `WeeklyDayGoalsPopover`.

### WeeklyDayGoalsPopover
**File**: `WeeklyDayGoalsPopover.tsx`
**Purpose**: Click-to-open popover for one day's Weekly Overview goals, anchored to the Weekly View events cell

**Features:**
- Wraps the events cell as a Radix `PopoverTrigger`. Content renders through `PopoverPortal` so the sticky, `overflow-hidden` column does not clip it.
- Body is `WeeklyGoalsDayColumn` (add, toggle, edit, delete, drag-move between days) with that day's goals from `useWeeklyGoals` in `WeeklyView`.
- Calendar-only events are listed in the day column. Primary-goal events are filtered out there because the goal list already shows them.
- Footer link **Open in Weekly Overview** goes to `/weekly-overview`.
- Goal writes dispatch `omega:weekly-goals-changed`, so the left column and the popover update in the same tab.

### WeeklyClassBlock
**File**: `WeeklyClassBlock.tsx`
**Purpose**: Dulled, read-only block for one recurring class on a Weekly View row

**Features:**
- Class color (`ClassScheduleTask.color`) at ~35% opacity behind muted name and time text, with a dashed border
- `pointer-events-none` so it never blocks double-click-to-create or task interactions
- Rendered by `WeeklyView` in both AM and PM rows, clipped to each row like tasks, below real tasks (z 20 vs 40)
- Data comes from `useClassScheduleOverlay` (`getClassesForDate`), not `tasksByDate`

### WeeklyDayNotesPanel
**File**: `WeeklyDayNotesPanel.tsx`
**Purpose**: Per-day notes overlay for Weekly View timeline rows

**Features:**
- Textarea overlay positioned over AM/PM timeline area
- Autosave (debounced) via `useDayNotes`; immediate flush on blur
- Stops pointer/double-click propagation so notes editing does not create tasks

### TaskAssignmentCalendar
**File**: `TaskAssignmentCalendar.tsx`
**Purpose**: Legacy calendar view for assigning pool tasks (not mounted in current DailyPlanner)

**Features:**
- Projects-calendar visual styling (month grid, 130px cells)
- Inbox tasks display section at top with "Add Task" button
- Drag & drop from pool to calendar dates
- Click-to-assign workflow (click task then click date)
- Task rescheduling between dates
- Monthly navigation and summary statistics
- Direct inbox task creation functionality

### Timeline Components

#### TaskCard
**File**: `TaskCard.tsx`
**Purpose**: Individual task representation in timeline

**Features:**
- Visual task display with color coding
- Past tasks on today are visually muted (`opacity-50`) but remain fully copyable, editable, and draggable
- Drag handles for repositioning (action buttons and resize handles do not initiate drag)
- Resize handles for duration adjustment
- Click actions for editing, copy-to-pool, and notes
- Action buttons scale with timeline row height (compact horizontal row on short rows)
- `overflow-visible` on card root so hover action buttons are not clipped at the right edge
- Time conflict indicators

#### TimelineColumn
**File**: `TimelineColumn.tsx`
**Purpose**: Single timeline period container. **Shared** by daily timeline and class schedule views.

**Features:**
- Hour-by-hour grid layout (hierarchical lines: major hours `border-border/30`, minor `border-border/10`; matches Class Schedule styling)
- Drop zone for task placement (double-click to create, drop from pool when onDropFromPool provided)
- Time markers and labels
- Period-specific styling (night, morning, afternoon, evening)
- Optional: readOnly (class schedule), drag/resize/copy-to-pool handlers, onDoubleClickAdd
- **`data-timeline-drop`** on the period container (includes sticky hour headers in drop hit-testing)
- Drag preview renders with `pointer-events-none` so live pointer tracking hits the timeline beneath
- Task wrapper uses `onPointerDown` + pointer capture (via `handleDragStart`); skips drag when pointer targets action buttons or resize handles
- Timeline task area uses `overflow-visible` so TaskCard buttons are not clipped by parent containers

### Sidebar Components

#### TaskPoolSidebar
**File**: `TaskPoolSidebar.tsx`
**Purpose**: Inbox tasks management

**Features:**
- List of inbox tasks
- Add new pool tasks
- Drag to timeline or calendar
- Bulk operations (clear pool)

#### PinnedTasksSidebar
**File**: `PinnedTasksSidebar.tsx`
**Purpose**: Important tasks tracking

**Features:**
- Due date countdown
- Priority task management
- Overdue task highlighting
- Sync with timeline functionality

### Modal Components

#### EditTaskModal
**File**: `EditTaskModal.tsx`
**Purpose**: Comprehensive task editing interface

#### ViewTaskNotesModal
**File**: `ViewTaskNotesModal.tsx`
**Purpose**: Read-only task notes display

## State Management

All components use the `useDailyPlannerState` hook for:
- Task CRUD operations
- Timeline state management
- Sidebar state coordination
- Calendar integration
- View mode management

## Navigation Flow

```
DailyPlanner
├── Default: MergedDailyView (SchedulingSidebar + timeline panels)
└── Weekly View (?view=weekly)
    └── WeeklyView
```

## Usage Patterns

1. **Daily Planning**: Sidebar **Daily** opens `/class-schedule?showDailyTasks=true` (stacked week of daily tasks). **Advanced** on that page opens the full DailyPlanner at `/?view=monthly`.
2. **Weekly Overview**: Use **Daily Planner** → **Week** in the sidebar or `/?view=weekly` to see scheduled and inbox tasks across the week
3. **Task Assignment**: Use the sidebar mini calendar and inbox to assign pool tasks to dates
4. **Inbox Management**: Add unscheduled tasks in the sidebar inbox; drag to calendar or timeline
5. **Task Management**: Edit tasks through modals accessible from all views

## Class Schedule (Recurring)

**File**: `ClassSchedule.tsx`  
**Route**: `/class-schedule`

**View:**
- 7 vertically stacked day cards (Monday-first ordering), each rendering morning/afternoon/evening rows that fill the card width (six equal hours). The current-time line spans the full task track.
- Supports vertical scrolling through all seven day cards.
- Snaps to today's day card once per visit, after hydration and without animation (`useLayoutEffect` on `hydrated`, instant `scrollTop`). Applies to both Classes and Daily Tasks modes.
- Preserves class CRUD flows (double-click add, card click edit, modal delete) and keeps recurring storage keyed by day-of-week.
- **Task card actions**: View Notes, Edit, Copy to that day's daily planner pool (`copyTaskToPool` via `useDailyPlanner`), drag (same weekday), and resize (edge handles) work on class cards. Copy shows a brief confirmation; the duplicate is unscheduled so it appears in Advanced Daily's pool bar. Uses pointer capture and `timelineDragUtils` for hour snapping; commits via `updateClassTaskTime` in `useClassScheduleState`.
- **Daily Tasks view**: Sidebar **Daily** opens this mode at `/class-schedule?showDailyTasks=true`. Header toggle **Classes | Daily Tasks** switches between recurring class schedule and this week's daily planner tasks (exclusive views) and updates the URL. Preference also persists in `omega-planner-class-schedule-show-daily-tasks`. Daily Tasks mode has an **Advanced** button to the full DailyPlanner (`/?view=monthly`). Daily Tasks supports full CRUD, drag, resize, and copy-to-pool; changes persist to Daily Planner storage. Recurring classes also appear as dulled, read-only blocks (`WeeklyClassBlock`, `pointer-events-none`, z 20 under tasks); the **Hide Classes** / **Show Classes** button toggles them (`omega-planner-daily-show-classes`). Class Schedule has no sidebar entry; switch to **Classes** with the in-page toggle. Class mode supports recurring class CRUD, drag, resize, and copy-to-pool.
- **Hydration**: `useClassScheduleState` loads classes after mount (`hydrated`). The view shows "Loading class schedule..." until then so server HTML cannot disagree with localStorage counts.
