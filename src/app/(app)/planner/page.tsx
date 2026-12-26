"use client";
import { useMemo, useState, useEffect } from "react";
import { useAuth } from "@/contexts/auth-provider";
import {
  ALL_PLANNERS,
  plannerVisibleUsers,
} from "@/components/planner/planner-visibility";
import CreateEventDialog from "@/components/planner/create-event-dialog";
import styles from "@/components/planner/planner-dashboard.module.css";
import PlannerDashboard from "@/components/planner/planner-dashboard";
import { isValid, startOfMonth, parseISO } from "date-fns";
import { useSearchParams, useRouter } from "next/navigation";

export default function PlannerPage() {
  const { user, users } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const defaultTeam =
    (!searchParams.get("userId") ||
      searchParams.get("userId") === ALL_PLANNERS) &&
    !searchParams.get("task") &&
    !searchParams.get("date");
  const defaultScope = defaultTeam ? ALL_PLANNERS : "mine";
  const [selectedUserId, setSelectedUserId] = useState<string>(() => {
    const urlUserId = searchParams.get("userId");
    return urlUserId || defaultScope;
  });

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => {
    const urlDate = searchParams.get("date");
    return urlDate && isValid(parseISO(urlDate))
      ? parseISO(urlDate)
      : new Date();
  });

  const [currentMonth, setCurrentMonth] = useState(() => {
    const urlDate = searchParams.get("date");
    return urlDate && isValid(parseISO(urlDate))
      ? startOfMonth(parseISO(urlDate))
      : startOfMonth(new Date());
  });

  const visibleUsers = useMemo(
    () => plannerVisibleUsers(user, users),
    [user, users],
  );
  const visibleUserIds = useMemo(
    () => visibleUsers.map((u) => u.id),
    [visibleUsers],
  );
  const mineIds = useMemo(() => (user ? [user.id] : []), [user?.id]);
  const safeSelectedUserId =
    selectedUserId === "mine" ||
    selectedUserId === ALL_PLANNERS ||
    visibleUserIds.includes(selectedUserId)
      ? selectedUserId
      : ALL_PLANNERS;
  useEffect(() => {
    setSelectedUserId(searchParams.get("userId") || defaultScope);
  }, [searchParams, defaultScope]);

  const handleUserChange = (userId: string) => {
    setSelectedUserId(userId);
    router.push(`/planner?userId=${userId}`, { scroll: false });
  };

  if (!user) return null;
  return (
    <div className={styles.page}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <h1>Project planning</h1>
        <div className="flex flex-wrap gap-2">
          <CreateEventDialog isDelegating />
          <CreateEventDialog isPlanning />
        </div>
      </div>
      <PlannerDashboard
        key={user.id}
        defaultTeam={defaultTeam}
        scope={safeSelectedUserId}
        chooseUser={handleUserChange}
        members={visibleUsers}
        reviewTeam={() => handleUserChange(ALL_PLANNERS)}
        selectedUserId={
          safeSelectedUserId === "mine" ? user.id : safeSelectedUserId
        }
        visibleUserIds={
          safeSelectedUserId === "mine" ? mineIds : visibleUserIds
        }
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
        currentMonth={currentMonth}
        setCurrentMonth={setCurrentMonth}
      />
    </div>
  );
}
