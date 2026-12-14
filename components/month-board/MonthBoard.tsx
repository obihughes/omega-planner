'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  CollisionDetection,
  DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  pointerWithin,
} from '@dnd-kit/core';
import { nanoid } from 'nanoid';
import { format } from 'date-fns';
import Link from 'next/link';
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, GripVertical, Rows3, Target, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { getGoalColorScheme } from '@/components/weekly-goals/goalColors';
import { useCalendarData } from '@/hooks/useCalendarData';
import { useWeeklyGoals } from '@/hooks/useWeeklyGoals';
import type { CalendarEvent, CalendarPeriod } from '@/types/calendar';
import type { WeeklyGoal } from '@/types/goals';
import type { MonthBoardNote, MonthBoardState, MonthNoteSource, MonthNoteTarget } from '@/types/monthBoard';
import { DAYS_PER_WEEK } from '@/types/monthBoard';
import {
  ensureWeekInState,
  getWeekSlot,
  MonthBoardStorage,
} from '@/utils/monthBoardStorage';
import {
  formatMonthShortLabel,
  getCurrentMonthKey,
  getDefaultWeekStartKeyForMonth,
  getNextWeek,
  getPreviousWeek,
  getWeeksInMonth,
  getYearMonthKeys,
} from '@/utils/monthBoardDates';
import {
  addDaysToDateKey,
  dateFromDateKey,
  getDateKey,
  getTodayDateKey,
  getWeekStartKeyFromDateKey,
} from '@/utils/dateUtils';
import { getContrastColor } from '@/utils/colorUtils';

type MonthBoardCalendarItem = {
  kind: 'event' | 'period';
  id: string;
  title: string;
  color: string;
  detail?: string;
};

function calendarItemsForWeek(
  dateKeys: string[],
  events: CalendarEvent[],
  periods: CalendarPeriod[]
): Map<string, MonthBoardCalendarItem[]> {
  const byDate = new Map<string, MonthBoardCalendarItem[]>();
  for (const key of dateKeys) byDate.set(key, []);
  if (dateKeys.length === 0) return byDate;

  const weekStart = dateKeys[0];
  const weekEnd = dateKeys[dateKeys.length - 1];

  for (const event of events) {
    if (event.readOnly || event.source === 'primary-goal') continue;
    const title = event.title.trim();
    if (!title) continue;
    const key = event.dateKey || getDateKey(event.date);
    const list = byDate.get(key);
    if (!list) continue;
    const detail = event.description?.trim() || event.notes?.trim();
    list.push({ kind: 'event', id: event.id, title, color: event.color, detail });
  }

  for (const period of periods) {
    const title = period.title.trim();
    if (!title) continue;
    const start = period.startDateKey || getDateKey(period.startDate);
    const end = period.endDateKey || getDateKey(period.endDate);
    const from = start <= end ? start : end;
    const to = start <= end ? end : start;
    if (to < weekStart || from > weekEnd) continue;
    const detail = period.description?.trim() || period.notes?.trim();
    for (const key of dateKeys) {
      if (key < from || key > to) continue;
      byDate.get(key)?.push({ kind: 'period', id: period.id, title, color: period.color, detail });
    }
  }

  return byDate;
}

/** Week goal notes: grows vertically with content */
function AutosizeTextarea({
  className,
  value,
  ...props
}: React.ComponentProps<typeof Textarea>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const v = typeof value === 'string' ? value : '';

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [v]);

  return (
    <Textarea
      ref={ref}
      value={value}
      rows={1}
      className={cn('resize-none overflow-hidden', className)}
      {...props}
    />
  );
}

function escapeWeekKey(weekStartKey: string): string {
  return weekStartKey.replace(/-/g, '');
}

function dropWeekId(weekStartKey: string) {
  return `mbd-${escapeWeekKey(weekStartKey)}-week`;
}

function dropDayId(weekStartKey: string, dayIndex: number) {
  return `mbd-${escapeWeekKey(weekStartKey)}-d${dayIndex}`;
}

function draggableNoteId(noteId: string) {
  return `mbn-${noteId}`;
}

function parseDraggableNoteId(id: string | number): string | null {
  const s = String(id);
  if (!s.startsWith('mbn-')) return null;
  return s.slice(4);
}

function parseDropTarget(id: string | number): MonthNoteTarget | null {
  const s = String(id);
  const wk = /^mbd-(\d{8})-week$/.exec(s);
  if (wk) {
    const k = wk[1];
    const weekStartKey = `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
    return { kind: 'week', weekStartKey };
  }
  const dy = /^mbd-(\d{8})-d(\d+)$/.exec(s);
  if (dy) {
    const k = dy[1];
    const weekStartKey = `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
    return { kind: 'day', weekStartKey, dayIndex: Number(dy[2]) };
  }
  return null;
}

const monthBoardCollision: CollisionDetection = (args) => {
  const collisions = pointerWithin(args);
  const drop = collisions.find((c) => String(c.id).startsWith('mbd-'));
  if (drop) return [drop];
  return collisions;
};

function sameTarget(a: MonthNoteSource | MonthNoteTarget, b: MonthNoteTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'week' && b.kind === 'week') return a.weekStartKey === b.weekStartKey;
  if (a.kind === 'day' && b.kind === 'day') {
    return a.weekStartKey === b.weekStartKey && a.dayIndex === b.dayIndex;
  }
  return false;
}

function formatMonthTitle(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  return format(new Date(year, month - 1, 1), 'MMMM yyyy');
}

function formatWeekRangeLabel(mondayKey: string): string {
  const start = dateFromDateKey(mondayKey);
  const sundayKey = addDaysToDateKey(mondayKey, DAYS_PER_WEEK - 1);
  const end = dateFromDateKey(sundayKey);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${format(start, 'MMM d')}–${format(end, 'd, yyyy')}`;
  }
  return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
}

function formatDayParts(dateKey: string): { dow: string; dom: string } {
  const d = dateFromDateKey(dateKey);
  return { dow: format(d, 'EEE'), dom: format(d, 'd') };
}

/** Weeks kept mounted above and below the open week. Scrolling adds more. */
const WEEKS_BEFORE = 3;
const WEEKS_AFTER = 8;
const WEEK_CHUNK = 4;
const MAX_WEEK_WINDOW = 36;
const PREPEND_THRESHOLD_PX = 320;
const APPEND_THRESHOLD_PX = 640;

function shiftWeek(weekStartKey: string, weeks: number): string {
  return addDaysToDateKey(weekStartKey, weeks * DAYS_PER_WEEK);
}

function buildWeekWindow(centerWeekStartKey: string): string[] {
  const start = shiftWeek(centerWeekStartKey, -WEEKS_BEFORE);
  const count = WEEKS_BEFORE + 1 + WEEKS_AFTER;
  return Array.from({ length: count }, (_, index) => shiftWeek(start, index));
}

function ensureWeekWindow(keys: string[] | null, weekStartKey: string): string[] {
  if (keys?.includes(weekStartKey)) return keys;
  return buildWeekWindow(weekStartKey);
}

function prependWeeks(keys: string[]): string[] {
  const extra = Array.from({ length: WEEK_CHUNK }, (_, index) =>
    shiftWeek(keys[0], -(WEEK_CHUNK - index))
  );
  const next = extra.concat(keys);
  return next.length <= MAX_WEEK_WINDOW ? next : next.slice(0, MAX_WEEK_WINDOW);
}

function appendWeeks(keys: string[]): string[] {
  const last = keys[keys.length - 1];
  const extra = Array.from({ length: WEEK_CHUNK }, (_, index) => shiftWeek(last, index + 1));
  const next = keys.concat(extra);
  return next.length <= MAX_WEEK_WINDOW ? next : next.slice(next.length - MAX_WEEK_WINDOW);
}

/** First day of this week that falls in the month, so a month jump doesn't land on the previous month. */
function anchorDateForWeekInMonth(monthKey: string, weekStartKey: string): string {
  for (let dayIndex = 0; dayIndex < DAYS_PER_WEEK; dayIndex++) {
    const dateKey = addDaysToDateKey(weekStartKey, dayIndex);
    if (dateKey.slice(0, 7) === monthKey) return dateKey;
  }
  return weekStartKey;
}

function topVisibleDateKey(scroller: HTMLElement): string | null {
  const edge = scroller.getBoundingClientRect().top + 1;
  const rows = scroller.querySelectorAll<HTMLElement>('[data-date-key]');
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (row.getBoundingClientRect().bottom > edge) {
      return row.dataset.dateKey ?? null;
    }
  }
  return null;
}

type ScrollAdjust = {
  anchorKey: string;
  oldScrollTop: number;
  oldContentY: number;
};

function contentY(scroller: HTMLElement, node: HTMLElement): number {
  return node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

function syncYearFromMonth(draft: MonthBoardState, monthKey: string): void {
  const y = Number(monthKey.slice(0, 4));
  if (!Number.isNaN(y) && y !== draft.year) {
    draft.year = y;
  }
}

function cloneState(s: MonthBoardState): MonthBoardState {
  const weeks: MonthBoardState['weeks'] = {};
  for (const [key, slot] of Object.entries(s.weeks)) {
    weeks[key] = {
      weekNotes: slot.weekNotes.map((n) => ({ ...n })),
      days: slot.days.map((col) => col.map((n) => ({ ...n }))),
    };
  }
  return { ...s, weeks };
}

function removeNote(
  draft: MonthBoardState,
  source: MonthNoteSource,
  noteId: string
): MonthBoardNote | null {
  const slot = draft.weeks[source.weekStartKey];
  if (!slot) return null;

  if (source.kind === 'week') {
    const i = slot.weekNotes.findIndex((n) => n.id === noteId);
    if (i < 0) return null;
    const [removed] = slot.weekNotes.splice(i, 1);
    return removed;
  }

  const list = slot.days[source.dayIndex];
  if (!list) return null;
  const i = list.findIndex((n) => n.id === noteId);
  if (i < 0) return null;
  const [removed] = list.splice(i, 1);
  return removed;
}

function appendNote(draft: MonthBoardState, target: MonthNoteTarget, note: MonthBoardNote): void {
  const slot = ensureWeekInState(draft, target.weekStartKey);
  if (target.kind === 'week') {
    slot.weekNotes.push(note);
    return;
  }
  if (!slot.days[target.dayIndex]) {
    slot.days[target.dayIndex] = [];
  }
  slot.days[target.dayIndex].push(note);
}

export function MonthBoard() {
  const [state, setState] = useState<MonthBoardState | null>(null);
  /** Monday keys currently mounted in the continuous day scroller. */
  const [weekWindow, setWeekWindow] = useState<string[] | null>(null);
  /** View-only. Week goals stay in month-board storage either way. */
  const [showAllWeekGoals, setShowAllWeekGoals] = useState(false);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const weekWindowRef = useRef<string[] | null>(null);
  const pendingNavDateRef = useRef<string | null>(null);
  const [navToken, setNavToken] = useState(0);
  const ignoreScrollSyncRef = useRef(false);
  const scrollSyncGenRef = useRef(0);
  const edgeLockRef = useRef(false);
  const scrollAdjustRef = useRef<ScrollAdjust | null>(null);
  const handleScrollRef = useRef<() => void>(() => {});
  weekWindowRef.current = weekWindow;

  const visibleDateKeys = useMemo(() => {
    if (!weekWindow) return [];
    return weekWindow.flatMap((weekStartKey) =>
      Array.from({ length: DAYS_PER_WEEK }, (_, dayIndex) => addDaysToDateKey(weekStartKey, dayIndex))
    );
  }, [weekWindow]);

  const { getGoalsForDate } = useWeeklyGoals(visibleDateKeys);
  const { data: calendarData } = useCalendarData();

  const calendarByDate = useMemo(
    () => calendarItemsForWeek(visibleDateKeys, calendarData.events, calendarData.periods),
    [visibleDateKeys, calendarData.events, calendarData.periods]
  );

  useEffect(() => {
    const loaded = MonthBoardStorage.load();
    pendingNavDateRef.current = anchorDateForWeekInMonth(
      loaded.selectedMonthKey,
      loaded.selectedWeekStartKey
    );
    setWeekWindow(buildWeekWindow(loaded.selectedWeekStartKey));
    setState(loaded);
  }, []);

  useEffect(() => {
    if (!state) return;
    const t = window.setTimeout(() => MonthBoardStorage.save(state), 320);
    return () => window.clearTimeout(t);
  }, [state]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const monthKeys = useMemo(() => {
    if (!state) return [];
    return getYearMonthKeys(state.year);
  }, [state?.year]);

  const weeksInMonth = useMemo(() => {
    if (!state) return [];
    return getWeeksInMonth(state.selectedMonthKey);
  }, [state?.selectedMonthKey]);

  const currentWeek = useMemo(() => {
    if (!state) return null;
    return getWeekSlot(state, state.selectedWeekStartKey);
  }, [state]);

  const selectedWeekIndex = useMemo(() => {
    if (!state) return 0;
    return weeksInMonth.findIndex((w) => w.weekStartKey === state.selectedWeekStartKey);
  }, [state?.selectedWeekStartKey, weeksInMonth]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const focusWeek = useCallback((monthKey: string, weekStartKey: string) => {
    pendingNavDateRef.current = anchorDateForWeekInMonth(monthKey, weekStartKey);
    setNavToken((token) => token + 1);
    setWeekWindow((prev) => ensureWeekWindow(prev, weekStartKey));
    setState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      syncYearFromMonth(next, monthKey);
      next.selectedMonthKey = monthKey;
      next.selectedWeekStartKey = weekStartKey;
      ensureWeekInState(next, weekStartKey);
      return next;
    });
  }, []);

  const selectMonth = useCallback(
    (monthKey: string) => {
      focusWeek(monthKey, getDefaultWeekStartKeyForMonth(monthKey));
    },
    [focusWeek]
  );

  const selectWeek = useCallback(
    (weekStartKey: string) => {
      const monthKey = stateRef.current?.selectedMonthKey;
      if (!monthKey) return;
      focusWeek(monthKey, weekStartKey);
    },
    [focusWeek]
  );

  const goPreviousWeek = useCallback(() => {
    const prev = stateRef.current;
    if (!prev) return;
    const { monthKey, weekStartKey } = getPreviousWeek(prev.selectedMonthKey, prev.selectedWeekStartKey);
    focusWeek(monthKey, weekStartKey);
  }, [focusWeek]);

  const goNextWeek = useCallback(() => {
    const prev = stateRef.current;
    if (!prev) return;
    const { monthKey, weekStartKey } = getNextWeek(prev.selectedMonthKey, prev.selectedWeekStartKey);
    focusWeek(monthKey, weekStartKey);
  }, [focusWeek]);

  const applyVisibleDate = useCallback((dateKey: string) => {
    const weekStartKey = getWeekStartKeyFromDateKey(dateKey);
    const monthKey = dateKey.slice(0, 7);
    setState((prev) => {
      if (!prev) return prev;
      if (prev.selectedWeekStartKey === weekStartKey && prev.selectedMonthKey === monthKey) return prev;
      const year = Number(monthKey.slice(0, 4));
      const nextYear = !Number.isNaN(year) && year !== prev.year ? year : prev.year;
      if (!prev.weeks[weekStartKey]) {
        const next = cloneState(prev);
        syncYearFromMonth(next, monthKey);
        next.selectedMonthKey = monthKey;
        next.selectedWeekStartKey = weekStartKey;
        ensureWeekInState(next, weekStartKey);
        return next;
      }
      if (nextYear === prev.year) {
        return { ...prev, selectedMonthKey: monthKey, selectedWeekStartKey: weekStartKey };
      }
      return {
        ...prev,
        year: nextYear,
        selectedMonthKey: monthKey,
        selectedWeekStartKey: weekStartKey,
      };
    });
  }, []);

  handleScrollRef.current = () => {
    const el = scrollerRef.current;
    if (!el || showAllWeekGoals) return;

    if (!ignoreScrollSyncRef.current) {
      const dateKey = topVisibleDateKey(el);
      if (dateKey) applyVisibleDate(dateKey);
    }

    if (edgeLockRef.current) return;
    const keys = weekWindowRef.current;
    if (!keys?.length) return;
    const overflow = el.scrollHeight - el.clientHeight;
    if (overflow <= 0) return;

    if (el.scrollTop < PREPEND_THRESHOLD_PX) {
      const anchor = el.querySelector<HTMLElement>(`[data-week-anchor="${keys[0]}"]`);
      const oldScrollTop = el.scrollTop;
      scrollAdjustRef.current = {
        anchorKey: keys[0],
        oldScrollTop,
        oldContentY: anchor ? contentY(el, anchor) : 0,
      };
      edgeLockRef.current = true;
      setWeekWindow(prependWeeks(keys));
      return;
    }

    if (el.scrollHeight - el.scrollTop - el.clientHeight < APPEND_THRESHOLD_PX) {
      const next = appendWeeks(keys);
      if (next[0] !== keys[0]) {
        const anchor = el.querySelector<HTMLElement>(`[data-week-anchor="${next[0]}"]`);
        if (anchor) {
          const oldScrollTop = el.scrollTop;
          scrollAdjustRef.current = {
            anchorKey: next[0],
            oldScrollTop,
            oldContentY: contentY(el, anchor),
          };
        }
      }
      edgeLockRef.current = true;
      setWeekWindow(next);
    }
  };

  useLayoutEffect(() => {
    const adj = scrollAdjustRef.current;
    const el = scrollerRef.current;
    if (!adj || !el) {
      if (!pendingNavDateRef.current) edgeLockRef.current = false;
      return;
    }
    scrollAdjustRef.current = null;
    const anchor = el.querySelector<HTMLElement>(`[data-week-anchor="${adj.anchorKey}"]`);
    if (anchor) {
      const newContentY = contentY(el, anchor);
      el.scrollTop = newContentY - adj.oldContentY + adj.oldScrollTop;
    }
    edgeLockRef.current = false;
  }, [weekWindow]);

  useLayoutEffect(() => {
    const dateKey = pendingNavDateRef.current;
    const el = scrollerRef.current;
    if (!dateKey || !el || showAllWeekGoals) return;
    const child = el.querySelector<HTMLElement>(`[data-date-key="${dateKey}"]`);
    if (!child) return;
    const generation = ++scrollSyncGenRef.current;
    ignoreScrollSyncRef.current = true;
    el.scrollTop += child.getBoundingClientRect().top - el.getBoundingClientRect().top;
    pendingNavDateRef.current = null;
    window.setTimeout(() => {
      if (scrollSyncGenRef.current !== generation) return;
      ignoreScrollSyncRef.current = false;
      handleScrollRef.current();
    }, 0);
  }, [weekWindow, showAllWeekGoals, navToken]);

  useEffect(() => {
    if (showAllWeekGoals) return;
    const el = scrollerRef.current;
    if (!el) return;
    let timer = 0;
    const onScroll = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        handleScrollRef.current();
      }, 32);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (timer) window.clearTimeout(timer);
    };
  }, [showAllWeekGoals, weekWindow]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const noteId = parseDraggableNoteId(active.id);
    if (!noteId) return;
    const source = active.data.current?.source as MonthNoteSource | undefined;
    if (!source) return;
    const target = parseDropTarget(over.id);
    if (!target) return;
    if (sameTarget(source, target)) return;

    setState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const moved = removeNote(next, source, noteId);
      if (!moved) return prev;
      appendNote(next, target, moved);
      return next;
    });
  }, []);

  const deleteNote = useCallback((source: MonthNoteSource, noteId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      removeNote(next, source, noteId);
      return next;
    });
  }, []);

  const updateNoteText = useCallback((source: MonthNoteSource, noteId: string, text: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const slot = next.weeks[source.weekStartKey];
      if (!slot) return prev;
      if (source.kind === 'week') {
        const n = slot.weekNotes.find((x) => x.id === noteId);
        if (n) n.text = text;
      } else {
        const n = slot.days[source.dayIndex]?.find((x) => x.id === noteId);
        if (n) n.text = text;
      }
      return next;
    });
  }, []);

  const upsertWeekInlineNote = useCallback((weekStartKey: string, noteId: string, text: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const list = ensureWeekInState(next, weekStartKey).weekNotes;
      if (list.length === 0) {
        list.push({ id: noteId, text });
      } else if (list.length === 1 && list[0].id === noteId) {
        list[0].text = text;
      }
      return next;
    });
  }, []);

  const upsertDayInlineNote = useCallback(
    (weekStartKey: string, dayIndex: number, noteId: string, text: string) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = cloneState(prev);
        const slot = ensureWeekInState(next, weekStartKey);
        if (!slot.days[dayIndex]) slot.days[dayIndex] = [];
        const list = slot.days[dayIndex];
        if (list.length === 0) {
          list.push({ id: noteId, text });
        } else if (list.length === 1 && list[0].id === noteId) {
          list[0].text = text;
        }
        return next;
      });
    },
    []
  );

  if (!state || !currentWeek) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground text-sm">Loading…</div>
    );
  }

  const weekStartKey = state.selectedWeekStartKey;
  const rangeLabel = formatWeekRangeLabel(weekStartKey);
  const todayMonthKey = getCurrentMonthKey();

  return (
    <DndContext sensors={sensors} collisionDetection={monthBoardCollision} onDragEnd={handleDragEnd}>
      <div className="flex h-full min-h-0 flex-col gap-3 bg-muted p-4 md:p-6">
        <header className="w-fit shrink-0 rounded-lg border border-border bg-card px-3 py-1.5">
          <h1 className="text-lg font-semibold tracking-tight">Month board</h1>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden lg:flex-row">
          <MonthPicker
            year={state.year}
            monthKeys={monthKeys}
            selectedMonthKey={state.selectedMonthKey}
            todayMonthKey={todayMonthKey}
            onSelect={selectMonth}
          />

          <WeekSelector
            weeks={weeksInMonth}
            selectedWeekStartKey={state.selectedWeekStartKey}
            selectedWeekIndex={selectedWeekIndex}
            showAllWeekGoals={showAllWeekGoals}
            onSelect={selectWeek}
            onPrevious={goPreviousWeek}
            onNext={goNextWeek}
            onToggleAllWeekGoals={() => setShowAllWeekGoals((open) => !open)}
          />

          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-muted">
            {showAllWeekGoals ? (
              <>
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                      All week goals
                    </span>
                    <span className="ml-2 text-sm font-medium text-foreground">
                      {formatMonthTitle(state.selectedMonthKey)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      pendingNavDateRef.current = anchorDateForWeekInMonth(
                        state.selectedMonthKey,
                        state.selectedWeekStartKey
                      );
                      setShowAllWeekGoals(false);
                    }}
                  >
                    This week
                  </Button>
                </div>
                <MonthGoalsOverview
                  weeks={weeksInMonth}
                  state={state}
                  selectedWeekStartKey={state.selectedWeekStartKey}
                  onOpenWeek={(weekStartKey) => {
                    focusWeek(state.selectedMonthKey, weekStartKey);
                    setShowAllWeekGoals(false);
                  }}
                  onDelete={deleteNote}
                  onTextChange={updateNoteText}
                  onUpsertInline={upsertWeekInlineNote}
                />
              </>
            ) : (
              <>
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                      Week {selectedWeekIndex >= 0 ? selectedWeekIndex + 1 : 1}
                    </span>
                    <span className="ml-2 text-sm font-medium tabular-nums text-foreground">{rangeLabel}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setShowAllWeekGoals(true)}
                  >
                    <Rows3 className="mr-1.5 h-3.5 w-3.5" />
                    All week goals
                  </Button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 md:flex-row md:items-stretch md:p-4">
                  <div className="max-h-[38vh] shrink-0 overflow-y-auto md:max-h-none md:w-[min(100%,330px)] md:self-stretch">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Week goal</p>
                    <WeekGoalPanel
                      key={weekStartKey}
                      weekStartKey={weekStartKey}
                      notes={currentWeek.weekNotes}
                      onDelete={(id) => deleteNote({ kind: 'week', weekStartKey }, id)}
                      onTextChange={(id, text) => updateNoteText({ kind: 'week', weekStartKey }, id, text)}
                      onUpsertInline={(noteId, text) => upsertWeekInlineNote(weekStartKey, noteId, text)}
                    />
                  </div>

                  <div
                    ref={scrollerRef}
                    className="min-h-0 min-w-0 flex-1 overflow-y-auto [overflow-anchor:none]"
                  >
                    {(weekWindow ?? [weekStartKey]).map((rowWeekStartKey) => {
                      const rowWeek = getWeekSlot(state, rowWeekStartKey);
                      return (
                        <section key={rowWeekStartKey} className="space-y-2 pb-3">
                          <div
                            data-week-anchor={rowWeekStartKey}
                            className={cn(
                              'px-1 pt-1 text-[11px] font-semibold uppercase tracking-wide',
                              rowWeekStartKey === weekStartKey ? 'text-primary' : 'text-muted-foreground'
                            )}
                          >
                            {formatWeekRangeLabel(rowWeekStartKey)}
                          </div>
                          {Array.from({ length: DAYS_PER_WEEK }, (_, dayIndex) => {
                            const dateKey = addDaysToDateKey(rowWeekStartKey, dayIndex);
                            const { dow, dom } = formatDayParts(dateKey);
                            const isToday = dateKey === getTodayDateKey();
                            const primaryGoals = getGoalsForDate(dateKey).filter(
                              (goal) => goal.goalType === 'primary' && goal.title.trim()
                            );
                            return (
                              <DayRow
                                key={dateKey}
                                dateKey={dateKey}
                                weekStartKey={rowWeekStartKey}
                                dayIndex={dayIndex}
                                dow={dow}
                                dom={dom}
                                isToday={isToday}
                                calendarItems={calendarByDate.get(dateKey) ?? []}
                                primaryGoals={primaryGoals}
                                notes={rowWeek.days[dayIndex] ?? []}
                                onDelete={(id) =>
                                  deleteNote({ kind: 'day', weekStartKey: rowWeekStartKey, dayIndex }, id)
                                }
                                onTextChange={(id, text) =>
                                  updateNoteText(
                                    { kind: 'day', weekStartKey: rowWeekStartKey, dayIndex },
                                    id,
                                    text
                                  )
                                }
                                onUpsertInline={(noteId, text) =>
                                  upsertDayInlineNote(rowWeekStartKey, dayIndex, noteId, text)
                                }
                              />
                            );
                          })}
                        </section>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </main>
        </div>
      </div>
    </DndContext>
  );
}

function MonthPicker({
  year,
  monthKeys,
  selectedMonthKey,
  todayMonthKey,
  onSelect,
}: {
  year: number;
  monthKeys: string[];
  selectedMonthKey: string;
  todayMonthKey: string;
  onSelect: (monthKey: string) => void;
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-2 rounded-xl border border-border bg-muted p-3 lg:w-[120px] lg:max-w-[120px]">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{year}</h2>
      <nav className="flex flex-row flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
        {monthKeys.map((monthKey) => {
          const isSelected = monthKey === selectedMonthKey;
          const isCurrentMonth = monthKey === todayMonthKey;
          return (
            <button
              key={monthKey}
              type="button"
              onClick={() => onSelect(monthKey)}
              className={cn(
                'rounded-md px-3 py-2 text-sm font-medium transition-colors text-left',
                isSelected
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-card hover:text-foreground',
                isCurrentMonth && !isSelected && 'ring-1 ring-primary/30'
              )}
            >
              {formatMonthShortLabel(monthKey)}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

function WeekSelector({
  weeks,
  selectedWeekStartKey,
  selectedWeekIndex,
  showAllWeekGoals,
  onSelect,
  onPrevious,
  onNext,
  onToggleAllWeekGoals,
}: {
  weeks: { weekIndex: number; weekStartKey: string }[];
  selectedWeekStartKey: string;
  selectedWeekIndex: number;
  showAllWeekGoals: boolean;
  onSelect: (weekStartKey: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleAllWeekGoals: () => void;
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-2 rounded-xl border border-border bg-muted p-3 lg:w-[160px] lg:max-w-[160px]">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Weeks</h2>
      <Button
        type="button"
        variant={showAllWeekGoals ? 'default' : 'outline'}
        size="sm"
        className="w-full justify-start px-2"
        onClick={onToggleAllWeekGoals}
        aria-pressed={showAllWeekGoals}
      >
        <Rows3 className="mr-1.5 h-3.5 w-3.5 shrink-0" />
        All goals
      </Button>
      <nav className="flex flex-col gap-1">
        {weeks.map(({ weekIndex, weekStartKey }) => {
          const isSelected = weekStartKey === selectedWeekStartKey;
          const label = formatWeekRangeLabel(weekStartKey);
          return (
            <button
              key={weekStartKey}
              type="button"
              onClick={() => onSelect(weekStartKey)}
              className={cn(
                'rounded-md px-3 py-2 text-left text-sm transition-colors',
                isSelected
                  ? 'bg-card font-medium text-foreground ring-1 ring-border'
                  : 'text-muted-foreground hover:bg-card hover:text-foreground'
              )}
            >
              <span className="block text-xs font-semibold text-primary/80">Week {weekIndex + 1}</span>
              <span className="block text-xs tabular-nums">{label}</span>
            </button>
          );
        })}
      </nav>
      <div className="mt-auto flex gap-1 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onPrevious}
          aria-label="Previous week"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onNext}
          aria-label="Next week"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      {selectedWeekIndex >= 0 && (
        <p className="text-center text-[11px] text-muted-foreground">
          Week {selectedWeekIndex + 1} of {weeks.length}
        </p>
      )}
    </aside>
  );
}

function MonthGoalsOverview({
  weeks,
  state,
  selectedWeekStartKey,
  onOpenWeek,
  onDelete,
  onTextChange,
  onUpsertInline,
}: {
  weeks: { weekIndex: number; weekStartKey: string }[];
  state: MonthBoardState;
  selectedWeekStartKey: string;
  onOpenWeek: (weekStartKey: string) => void;
  onDelete: (source: MonthNoteSource, noteId: string) => void;
  onTextChange: (source: MonthNoteSource, noteId: string, text: string) => void;
  onUpsertInline: (weekStartKey: string, noteId: string, text: string) => void;
}) {
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    cardRefs.current[selectedWeekStartKey]?.scrollIntoView({ block: 'nearest' });
  }, [selectedWeekStartKey]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 md:p-4">
      {weeks.map(({ weekIndex, weekStartKey }) => {
        const notes = getWeekSlot(state, weekStartKey).weekNotes;
        const isSelected = weekStartKey === selectedWeekStartKey;
        const source: MonthNoteSource = { kind: 'week', weekStartKey };
        return (
          <section
            key={weekStartKey}
            ref={(node) => {
              cardRefs.current[weekStartKey] = node;
            }}
            className={cn(
              'rounded-lg border border-border bg-card/60 p-3',
              isSelected && 'ring-1 ring-primary/40'
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Week {weekIndex + 1}
                </span>
                <span className="ml-2 text-sm font-medium tabular-nums text-foreground">
                  {formatWeekRangeLabel(weekStartKey)}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => onOpenWeek(weekStartKey)}
              >
                Open days
              </Button>
            </div>
            <WeekGoalPanel
              compact
              weekStartKey={weekStartKey}
              notes={notes}
              onDelete={(id) => onDelete(source, id)}
              onTextChange={(id, text) => onTextChange(source, id, text)}
              onUpsertInline={(noteId, text) => onUpsertInline(weekStartKey, noteId, text)}
            />
          </section>
        );
      })}
    </div>
  );
}

function WeekGoalPanel({
  weekStartKey,
  notes,
  compact,
  onDelete,
  onTextChange,
  onUpsertInline,
}: {
  weekStartKey: string;
  notes: MonthBoardNote[];
  compact?: boolean;
  onDelete: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onUpsertInline: (noteId: string, text: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: dropWeekId(weekStartKey),
    data: { target: { kind: 'week', weekStartKey } },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-border bg-card p-2',
        compact ? 'min-h-[88px]' : 'min-h-[180px]',
        isOver && 'border-primary/60 bg-primary/5'
      )}
    >
      {notes.length <= 1 ? (
        <SlotNoteEditor
          note={notes[0]}
          source={{ kind: 'week', weekStartKey }}
          variant="week"
          compact={compact}
          autosizeText
          onEnsureNote={onUpsertInline}
          onTextChange={(id, text) => onTextChange(id, text)}
          onDelete={(id) => onDelete(id)}
        />
      ) : (
        notes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            source={{ kind: 'week', weekStartKey }}
            autosizeText
            onDelete={() => onDelete(note.id)}
            onTextChange={(text) => onTextChange(note.id, text)}
          />
        ))
      )}
    </div>
  );
}

function DayRow({
  dateKey,
  weekStartKey,
  dayIndex,
  dow,
  dom,
  isToday,
  calendarItems,
  primaryGoals,
  notes,
  onDelete,
  onTextChange,
  onUpsertInline,
}: {
  dateKey: string;
  weekStartKey: string;
  dayIndex: number;
  dow: string;
  dom: string;
  isToday: boolean;
  calendarItems: MonthBoardCalendarItem[];
  primaryGoals: WeeklyGoal[];
  notes: MonthBoardNote[];
  onDelete: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onUpsertInline: (noteId: string, text: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: dropDayId(weekStartKey, dayIndex),
    data: { target: { kind: 'day', weekStartKey, dayIndex } },
  });

  return (
    <div
      data-date-key={dateKey}
      className={cn(
        'flex gap-2 rounded-lg border border-transparent py-1 pl-1 pr-2 transition-colors',
        isToday && 'border-primary/20 bg-primary/5'
      )}
    >
      <div className="flex w-14 shrink-0 flex-col items-center justify-start pt-1 text-center sm:w-16">
        <span className="text-[11px] font-medium leading-tight text-foreground sm:text-xs">{dow}</span>
        <span
          className={cn(
            'text-sm tabular-nums leading-tight text-foreground sm:text-base',
            isToday && 'font-semibold text-primary'
          )}
        >
          {dom}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-[52px] min-w-0 flex-1 flex-col gap-1.5 rounded-md border border-border bg-card p-1.5',
          isOver && 'ring-2 ring-primary/35'
        )}
      >
        {calendarItems.length > 0 && (
          <ul className="flex flex-col gap-1">
            {calendarItems.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <CalendarItemChip item={item} />
              </li>
            ))}
          </ul>
        )}
        {primaryGoals.length > 0 && (
          <ul className="flex flex-col gap-1">
            {primaryGoals.map((goal) => (
              <li key={goal.id}>
                <PrimaryGoalChip goal={goal} />
              </li>
            ))}
          </ul>
        )}
        {notes.length <= 1 ? (
          <SlotNoteEditor
            note={notes[0]}
            source={{ kind: 'day', weekStartKey, dayIndex }}
            onEnsureNote={onUpsertInline}
            onTextChange={(id, text) => onTextChange(id, text)}
            onDelete={(id) => onDelete(id)}
          />
        ) : (
          notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              source={{ kind: 'day', weekStartKey, dayIndex }}
              onDelete={() => onDelete(note.id)}
              onTextChange={(text) => onTextChange(note.id, text)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function CalendarItemChip({ item }: { item: MonthBoardCalendarItem }) {
  const textColor = getContrastColor(item.color);
  const kindLabel = item.kind === 'period' ? 'Calendar period' : 'Calendar event';
  const label = item.detail
    ? `${item.title}. ${item.detail}. Opens the calendar.`
    : `${item.title}. Opens the calendar.`;
  const Icon = item.kind === 'period' ? CalendarRange : CalendarDays;

  return (
    <Link
      href="/calendar?view=monthly"
      title={label}
      aria-label={`${kindLabel}: ${item.title}`}
      className="flex items-start gap-1.5 rounded-md border px-2 py-1.5 text-sm font-medium leading-snug transition-opacity hover:opacity-90"
      style={{ backgroundColor: item.color, borderColor: item.color, color: textColor }}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{item.title}</span>
    </Link>
  );
}

function PrimaryGoalChip({ goal }: { goal: WeeklyGoal }) {
  const colorScheme = getGoalColorScheme(goal.color);
  const label = goal.notes?.trim()
    ? `${goal.title}. ${goal.notes.trim()}. Opens Weekly Overview.`
    : `${goal.title}. Opens Weekly Overview.`;

  return (
    <Link
      href="/weekly-overview"
      title={label}
      className={cn(
        'flex items-start gap-1.5 rounded-md border-2 px-2 py-1.5 text-sm font-semibold leading-snug transition-shadow hover:shadow-sm',
        colorScheme.bg,
        colorScheme.border,
        colorScheme.text,
        goal.done && 'line-through opacity-50'
      )}
    >
      <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{goal.title}</span>
    </Link>
  );
}

function SlotNoteEditor({
  note,
  source,
  variant = 'day',
  compact,
  autosizeText,
  onEnsureNote,
  onTextChange,
  onDelete,
}: {
  note?: MonthBoardNote;
  source: MonthNoteSource;
  variant?: 'day' | 'week';
  compact?: boolean;
  autosizeText?: boolean;
  onEnsureNote: (noteId: string, text: string) => void;
  onTextChange: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}) {
  const pendingIdRef = useRef<string | null>(note?.id ?? null);
  if (note) pendingIdRef.current = note.id;

  const noteId = note?.id ?? pendingIdRef.current;
  const hasNote = Boolean(note);

  const pendingDragId =
    source.kind === 'week'
      ? `mbn-pending-${escapeWeekKey(source.weekStartKey)}-w`
      : `mbn-pending-${escapeWeekKey(source.weekStartKey)}-d${source.dayIndex}`;

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: noteId ? draggableNoteId(noteId) : pendingDragId,
    data: { source },
    disabled: !hasNote,
  });

  const isWeek = variant === 'week';
  const text = note?.text ?? '';

  const handleTextChange = (value: string) => {
    if (note) {
      onTextChange(note.id, value);
      return;
    }
    const id = pendingIdRef.current ?? nanoid();
    pendingIdRef.current = id;
    onEnsureNote(id, value);
  };

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.55 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  const textareaClassName = cn(
    'flex-1 border-0 bg-transparent px-1 py-1.5 text-sm shadow-none focus-visible:ring-0',
    isWeek ? (compact ? 'min-h-[72px]' : 'min-h-[140px]') : 'min-h-[44px]',
    !autosizeText && 'resize-y'
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex min-w-0 max-w-full gap-1 rounded-lg border border-border bg-card p-1 shadow-sm',
        isDragging && 'shadow-md',
        !hasNote && 'border-dashed bg-transparent shadow-none'
      )}
    >
      {hasNote ? (
        <button
          type="button"
          className="mt-0.5 flex h-8 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
          aria-label="Drag note"
          {...listeners}
          {...attributes}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      ) : (
        <div className="mt-0.5 h-8 w-7 shrink-0" aria-hidden />
      )}
      {autosizeText ? (
        <AutosizeTextarea
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onPointerDownCapture={(e) => e.stopPropagation()}
          className={textareaClassName}
        />
      ) : (
        <Textarea
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onPointerDownCapture={(e) => e.stopPropagation()}
          className={textareaClassName}
          rows={isWeek ? 5 : 2}
        />
      )}
      {hasNote ? (
        <button
          type="button"
          onClick={() => onDelete(note!.id)}
          className="mt-0.5 flex h-8 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
          aria-label="Remove note"
        >
          <X className="h-4 w-4" />
        </button>
      ) : (
        <div className="mt-0.5 h-8 w-7 shrink-0" aria-hidden />
      )}
    </div>
  );
}

function NoteCard({
  note,
  source,
  autosizeText,
  onDelete,
  onTextChange,
}: {
  note: MonthBoardNote;
  source: MonthNoteSource;
  autosizeText?: boolean;
  onDelete: () => void;
  onTextChange: (text: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: draggableNoteId(note.id),
    data: { source },
  });

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.55 : 1,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex min-w-0 max-w-full gap-1 rounded-lg border border-border bg-card p-1 shadow-sm',
        isDragging && 'shadow-md'
      )}
    >
      <button
        type="button"
        className="mt-0.5 flex h-8 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
        aria-label="Drag note"
        {...listeners}
        {...attributes}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {autosizeText ? (
        <AutosizeTextarea
          value={note.text}
          onChange={(e) => onTextChange(e.target.value)}
          onPointerDownCapture={(e) => e.stopPropagation()}
          className="min-h-[44px] flex-1 border-0 bg-transparent px-1 py-1.5 text-sm shadow-none focus-visible:ring-0"
        />
      ) : (
        <Textarea
          value={note.text}
          onChange={(e) => onTextChange(e.target.value)}
          onPointerDownCapture={(e) => e.stopPropagation()}
          className="min-h-[44px] flex-1 resize-y border-0 bg-transparent px-1 py-1.5 text-sm shadow-none focus-visible:ring-0"
          rows={2}
        />
      )}
      <button
        type="button"
        onClick={onDelete}
        className="mt-0.5 flex h-8 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
        aria-label="Remove note"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
