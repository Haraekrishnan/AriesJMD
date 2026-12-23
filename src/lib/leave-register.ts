import {
  addDays,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from "date-fns";
import type { ManpowerProfile, LeaveRecord } from "./types";
export const canManageLeave = (role?: string) =>
  ["Admin", "Project Coordinator", "Document Controller"].includes(role || "");
type Detail = {
  area?: string;
  designation?: string;
  joined?: string;
  mobile?: string;
  reason?: string;
  leaveStatus?: string;
  rejoin?: string;
};
export type Fields = Detail & {
  leaveType: LeaveRecord["leaveType"];
  start: string;
  end: string;
  remarks: string;
};
type Actor = { id: string; name: string; role: string };
type Event = {
  by: string;
  name: string;
  at: number;
  action: string;
  values: Fields;
};
export type RegisterLeave = LeaveRecord & {
  sheet?: Detail;
  status?: string;
  register?: {
    enteredBy: string;
    enteredName: string;
    enteredAt: number;
    updatedAt: number;
    updatedName: string;
    version: number;
    events: Record<string, Event>;
  };
};
export const day = (v?: string) =>
  v && isValid(parseISO(v)) ? format(parseISO(v), "yyyy-MM-dd") : "";
export function days(start: string, end: string) {
  const n = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  return n > 0 ? n : 0;
}
export function endFor(start: string, duration: number) {
  if (
    !day(start) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 36500
  )
    return "";
  return format(addDays(parseISO(start), duration - 1), "yyyy-MM-dd");
}
export const fields = (l: RegisterLeave): Fields => ({
  ...l.sheet,
  rejoin: day(l.rejoinedDate),
  start: day(l.leaveStartDate),
  end: day(l.plannedEndDate),
  remarks: l.remarks || "",
  leaveType: l.leaveType,
});
export function saveLeave(
  p: ManpowerProfile,
  id: string,
  actor: Actor,
  data: Fields,
  expected: RegisterLeave | undefined,
  eventId: string,
  at: number,
  now = new Date(),
) {
  if (!canManageLeave(actor.role) || !actor.id) throw Error("Access denied.");
  const history: Record<string, RegisterLeave> = p.leaveHistory || {};
  const old = history[id];
  if (
    !!old !== !!expected ||
    (old &&
      (!old.register ||
        old.register.version !== expected?.register?.version ||
        old.rejoinedDate !== expected?.rejoinedDate ||
        old.status !== expected?.status ||
        old.leaveEndDate !== expected?.leaveEndDate ||
        old.isConfirmed !== expected?.isConfirmed ||
        JSON.stringify(fields(old)) !== JSON.stringify(fields(expected!))))
  )
    throw Error(
      "This entry changed. Cancel the edit and reopen the latest row.",
    );
  if (old?.status === "Cancelled") throw Error("This leave was cancelled.");
  const { start, end, leaveType } = data;
  if (
    !["Annual", "Emergency"].includes(leaveType) ||
    !start ||
    !end ||
    day(start) !== start ||
    day(end) !== end ||
    !days(start, end)
  )
    throw Error("Choose a valid leave type and date range.");
  const today = day(now.toISOString());
  const rejoin = data.rejoin ?? day(old?.rejoinedDate);
  if (rejoin && (day(rejoin) !== rejoin || rejoin <= start || rejoin > today))
    throw Error(
      "Actual rejoining must be after the start date and no later than today.",
    );
  if (data.joined && (day(data.joined) !== data.joined || data.joined > start))
    throw Error("Check joining date against the leave start.");
  const active = !rejoin && start <= today && end >= today;
  const through = rejoin
    ? format(addDays(parseISO(rejoin), -1), "yyyy-MM-dd")
    : end;
  if (start > today && !["Working", "On Leave"].includes(p.status))
    throw Error("Cannot schedule leave for an inactive employee.");
  const other = Object.entries(history).filter(
    ([key, l]) => key !== id && l && l.status !== "Cancelled",
  );
  if (
    other.some(([, l]) => {
      const from = day(l.leaveStartDate);
      const until = l.rejoinedDate
        ? format(addDays(parseISO(l.rejoinedDate), -1), "yyyy-MM-dd")
        : day(l.leaveEndDate) || day(l.plannedEndDate) || from;
      return from && from <= through && until >= start;
    })
  )
    throw Error(
      "Overlaps an existing leave for this employee. Check the profile.",
    );
  let status = p.status;
  const ownsStatus =
    old?.isConfirmed &&
    !old.rejoinedDate &&
    !old.leaveEndDate &&
    status === "On Leave";
  if (active) {
    if (status !== "Working" && !ownsStatus)
      throw Error("Check current employment or leave status first.");
    status = "On Leave";
  } else if (
    ownsStatus &&
    !other.some(([, l]) => l.isConfirmed && !l.rejoinedDate && !l.leaveEndDate)
  )
    status = "Working";
  const previous = old?.register;
  const event = (action: string, values: Fields) => ({
    action,
    values,
    by: actor.id,
    name: actor.name,
    at,
  });
  const register = {
    enteredBy: previous?.enteredBy || actor.id,
    enteredName: previous?.enteredName || actor.name,
    enteredAt: previous?.enteredAt || at,
    updatedAt: at,
    updatedName: actor.name,
    version: (previous?.version || 0) + 1,
    events: {
      ...previous?.events,
      [eventId]: event(old ? "Corrected and confirmed" : "Confirmed", data),
    },
  };
  const record: RegisterLeave = {
    ...old,
    id,
    leaveType,
    leaveStartDate: parseISO(start).toISOString(),
    plannedEndDate: parseISO(end).toISOString(),
    sheet: {
      area: data.area || "",
      designation: data.designation || "",
      joined: data.joined || "",
      mobile: data.mobile || "",
      reason: data.reason || "",
      leaveStatus: data.leaveStatus || "",
    },
    remarks: data.remarks.trim(),
    register,
    isConfirmed: true,
  };
  if (rejoin) {
    record.rejoinedDate = parseISO(rejoin).toISOString();
    delete record.leaveEndDate;
  } else {
    delete record.rejoinedDate;
    if (end < today) record.leaveEndDate = record.plannedEndDate;
    else delete record.leaveEndDate;
  }
  return { ...p, status, leaveHistory: { ...history, [id]: record } };
}
export function leaveTiming(leave: RegisterLeave | undefined, today: string) {
  if (!leave) return { kind: "draft", label: "Draft" };
  if (leave.status === "Cancelled")
    return { kind: "closed", label: "Cancelled" };
  if (leave.rejoinedDate) return { kind: "closed", label: "Rejoined" };
  // Past register imports copy the planned end into leaveEndDate automatically. That alone is not proof of a return.
  if (
    leave.leaveEndDate &&
    !(leave.register && leave.leaveEndDate === leave.plannedEndDate)
  )
    return { kind: "closed", label: "Ended" };
  const start = day(leave.leaveStartDate),
    end = day(leave.plannedEndDate);
  if (!start || !end || end < start)
    return { kind: "check", label: "Check dates" };
  const until = differenceInCalendarDays(parseISO(start), parseISO(today));
  const late = differenceInCalendarDays(parseISO(today), parseISO(end));
  if (late > 0) return { kind: "overdue", label: late + "d overdue" };
  if (until > 30) return { kind: "later", label: "Scheduled" };
  if (until > 0) return { kind: "upcoming", label: "In " + until + "d" };
  return {
    kind: "current",
    label:
      late === 0 ? "Ends today" : until === 0 ? "Starts today" : "On leave",
  };
}
