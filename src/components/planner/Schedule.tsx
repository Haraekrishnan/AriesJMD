"use client";
import { useState, type ReactNode } from "react";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  MessageCircle,
  MoreHorizontal,
} from "lucide-react";
import type { PlannerEvent } from "@/lib/types";
import { taskTiming } from "./planner-task-focus";
import s from "./schedule.module.css";
type Item = { event: PlannerEvent; eventDate: Date };
type Props = {
  date: Date;
  month: Date;
  today: string;
  rows: Item[];
  pick: (d: Date) => void;
  open: (r: Item) => void;
  owner: (r: Item) => ReactNode;
  note: (r: Item) => string;
  completion: (r: Item) => ReactNode;
  status: (r: Item) => string;
  week: boolean;
  setWeek: (v: boolean) => void;
};
const stamp = (d: Date) => format(d, "yyyy-MM-dd");
export default function Schedule({
  date,
  month,
  today,
  rows,
  pick,
  open,
  owner,
  note,
  completion,
  status,
  week,
  setWeek,
}: Props) {
  const [mode, modeTo] = useState<"Month" | "Week" | "Day">("Day");
  const [focus, choose] = useState("All");
  const [wide, expand] = useState(false);
  const [inspect, inspectRow] = useState("");
  const key = (r: Item) => r.event.id + stamp(r.eventDate);
  const group = (r: Item) =>
    taskTiming(r, today) === "overdue"
      ? "Overdue"
      : status(r) === "Not Started"
        ? "Planned"
        : status(r) === "In Progress"
          ? "In progress"
          : status(r);
  const days = eachDayOfInterval({
    start: startOfWeek(week ? date : startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(week ? date : endOfMonth(month), { weekStartsOn: 1 }),
  });
  const byDate = new Map<string, Item[]>();
  for (const r of rows) {
    const due = stamp(r.eventDate),
      done = status(r) === "Completed" && r.event.completionDates?.[due];
    for (const k of new Set([due, done]))
      if (k) {
        const list = byDate.get(k) || [];
        list.push(r);
        byDate.set(k, list);
      }
  }
  const daily = byDate.get(stamp(date)) || [];
  const rank = (r: Item) =>
    taskTiming(r, today) === "overdue"
      ? 0
      : taskTiming(r, today) === "closed"
        ? 2
        : 1;
  daily.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.event.time || "").localeCompare(b.event.time || ""),
  );
  const change = (d: Date) => {
    pick(d);
    choose("All");
    inspectRow("");
  };
  const switchTo = (next: typeof mode) => {
    modeTo(next);
    setWeek(next === "Week");
    expand(false);
    choose("All");
  };
  const selectDay = (d: Date) => {
    change(d);
    switchTo("Day");
  };
  const compact = mode === "Day";
  const highlights = Array.from(
    new Set([
      ...Array.from(new Set(daily.map(group))).map(
        (g) => daily.find((r) => group(r) === g)!,
      ),
      ...daily,
    ]),
  ).slice(0, 3);
  const filtered = daily.filter((r) => focus === "All" || focus === group(r));
  return (
    <div className={s.shell}>
      <div className={s.tools}>
        <button onClick={() => change(new Date(today + "T00:00:00"))}>
          Today
        </button>
        {(["Month", "Week", "Day"] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => switchTo(m)}>
            {m}
          </button>
        ))}
      </div>
      <div className={s.layout} data-split={compact && !wide}>
        {!wide && (
          <div>
            <section className={s.box}>
              <header>
                <button
                  aria-label="Previous period"
                  onClick={() =>
                    change(week ? addDays(date, -7) : addMonths(date, -1))
                  }
                >
                  <ChevronLeft />
                </button>
                <b>
                  {week
                    ? format(days[0], "d MMM") +
                      " – " +
                      format(days[6], "d MMM yyyy")
                    : format(month, "MMMM yyyy")}
                </b>
                <button
                  aria-label="Next period"
                  onClick={() =>
                    change(week ? addDays(date, 7) : addMonths(date, 1))
                  }
                >
                  <ChevronRight />
                </button>
              </header>
              <div className={s.grid} data-mini={compact}>
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <strong key={d}>{d}</strong>
                ))}
                {days.map((d) => {
                  const items = byDate.get(stamp(d)) || [];
                  return (
                    <div key={stamp(d)} data-out={!isSameMonth(d, month)}>
                      <button
                        aria-label={
                          format(d, "PPPP") + ", " + items.length + " tasks"
                        }
                        aria-pressed={isSameDay(date, d)}
                        onClick={() => selectDay(d)}
                      >
                        <b>{format(d, "d")}</b>
                        {compact && (
                          <span>
                            {Array.from(new Set(items.map(group)))
                              .slice(0, 3)
                              .map((g) => (
                                <i data-kind={g} key={g} />
                              ))}
                          </span>
                        )}
                      </button>
                      {!compact &&
                        items.slice(0, week ? 12 : 3).map((r) => (
                          <button
                            className={s.chip}
                            key={key(r)}
                            data-kind={group(r)}
                            onClick={() => open(r)}
                          >
                            {r.event.title}
                          </button>
                        ))}
                      {!compact && items.length > (week ? 12 : 3) && (
                        <button className={s.link} onClick={() => selectDay(d)}>
                          + {items.length - (week ? 12 : 3)} more
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
            {compact && (
              <section className={s.preview}>
                <b>
                  {format(date, "d MMMM")} · {daily.length} tasks
                </b>
                {highlights.map((r) => (
                  <button
                    key={key(r)}
                    data-kind={group(r)}
                    onClick={() => open(r)}
                  >
                    <b>{r.event.title}</b>
                    <small>{note(r)}</small>
                  </button>
                ))}
                {daily.length > 3 && (
                  <button
                    className={s.link}
                    onClick={() => {
                      choose("All");
                      expand(true);
                    }}
                  >
                    + {daily.length - 3} more →
                  </button>
                )}
              </section>
            )}
          </div>
        )}
        {compact && (
          <section className={s.box}>
            <header>
              <button
                aria-label="Previous day"
                onClick={() => change(addDays(date, -1))}
              >
                <ChevronLeft />
              </button>
              <b>{format(date, "EEEE, d MMMM")}</b>
              <span>{daily.length} tasks</span>
              <button
                aria-label="Next day"
                onClick={() => change(addDays(date, 1))}
              >
                <ChevronRight />
              </button>
              <button
                aria-label="Expand or restore day"
                onClick={() => expand(!wide)}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </button>
            </header>
            <nav>
              {[
                "All",
                "Overdue",
                "In progress",
                "Planned",
                "Completed",
                "Pending",
                "Not Applicable",
              ].map((g) => {
                const n =
                  g === "All"
                    ? daily.length
                    : daily.filter((r) => group(r) === g).length;
                return g === "All" || n > 0 || focus === g ? (
                  <button
                    key={g}
                    aria-pressed={focus === g}
                    onClick={() => choose(g)}
                  >
                    {g} {n}
                  </button>
                ) : null;
              })}
            </nav>
            <div className={s.list}>
              <div className={s.head}>
                <b>Time</b>
                <b>Task / Latest update</b>
                <b>Assigned to</b>
                <b>Status</b>
              </div>
              {filtered.map((r) => (
                <div key={key(r)} className={s.line} data-kind={group(r)}>
                  <strong>{r.event.time || "—"}</strong>
                  <button className={s.title} onClick={() => open(r)}>
                    <b>{r.event.title}</b>
                    <small>{note(r)}</small>
                  </button>
                  {owner(r)}
                  <span className={s.pill}>{group(r)}</span>
                  <div>
                    <button
                      aria-label={"Reply to " + r.event.title}
                      onClick={() => open(r)}
                    >
                      <MessageCircle />
                    </button>
                    <button
                      aria-label={"Details for " + r.event.title}
                      onClick={() =>
                        inspectRow(inspect === key(r) ? "" : key(r))
                      }
                    >
                      <MoreHorizontal />
                    </button>
                  </div>
                  {inspect === key(r) && (
                    <div className={s.detail}>
                      {r.event.category || "General"} · ID {r.event.id} · Due{" "}
                      {format(r.eventDate, "dd MMM yyyy")} {completion(r)}{" "}
                      <button className={s.link} onClick={() => open(r)}>
                        Add update / History
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {!filtered.length && (
                <p className="p-6 text-center">
                  No matching tasks for this day.
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
