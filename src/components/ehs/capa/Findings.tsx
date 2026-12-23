"use client";
import { useState } from "react";
import { useAuth } from "@/contexts/auth-provider";
import { useEhs } from "@/contexts/ehs-provider";
import { canReopen } from "@/lib/case-decision";
import { caseLabel, type Finding } from "@/lib/safety-library";
import { observationText } from "@/lib/ehs-observations";
import { workflowStatus, responsibleUserId } from "@/lib/capa-workflow";
import type { EhsObservation } from "@/lib/types";
import { GitBranch } from "lucide-react";

export function Findings({
  obs,
  openCase,
  compact = false,
}: {
  obs: EhsObservation;
  openCase: (id: string) => void;
  compact?: boolean;
}) {
  const { user, users } = useAuth();
  const { observations, splitObservation } = useEhs();
  const children = observations
    .filter((o) => o.parentId === obs.id)
    .sort((a, b) => a.id.localeCompare(b.id));
  const blank = (): Finding => ({
    description: "",
    category: obs.category,
    severity: obs.severity,
    assigneeId: obs.stages.Investigation?.assigneeId || "",
    targetDate: "",
  });
  const [rows, setRows] = useState(() => [blank(), blank()]);
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const canSplit =
    user &&
    !obs.parentId &&
    obs.status !== "Closed" &&
    (canReopen(user.role) ||
      obs.stages[obs.currentStage]?.assigneeId === user.id);
  if (obs.parentId)
    return compact ? null : (
      <button
        type="button"
        className="mb-3 text-sm font-semibold text-blue-700"
        onClick={() => openCase(obs.parentId!)}
      >
        ← Open parent observation {caseLabel({ id: obs.parentId })}
      </button>
    );
  if (!children.length && (compact || !canSplit)) return null;
  function change(i: number, patch: Partial<Finding>) {
    setRows(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  }
  return (
    <div
      className={
        compact
          ? "mt-2 font-sans text-xs"
          : "mb-3 rounded-xl border bg-white p-3 text-sm"
      }
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-3">
        {!!children.length && (
          <button
            type="button"
            className="rounded-md bg-blue-50 px-2 py-2 font-semibold text-blue-800"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "▾" : "▸"} {children.length} sub-observations
          </button>
        )}
        {!compact && canSplit && !editing && (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white"
            onClick={() => setEditing(true)}
          >
            <GitBranch size={16} />
            Split observation
          </button>
        )}
      </div>
      {expanded && (
        <div className="mt-2 divide-y">
          {children.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => openCase(c.id)}
              className="block w-full break-words py-3 text-left hover:bg-blue-50"
            >
              <strong className="text-blue-700">{caseLabel(c)}</strong> ·{" "}
              {c.irrelevant ? "Closed/Irrelevant" : workflowStatus(c)}
              <div className="text-slate-900">
                {observationText(c.description)}
              </div>
              <div className="text-xs text-slate-600">
                {c.currentStage} ·{" "}
                {users.find((u) => u.id === responsibleUserId(c))?.name ||
                  "Unassigned"}{" "}
                · {c.severity} risk
              </div>
            </button>
          ))}
        </div>
      )}
      {editing && canSplit && (
        <form
          className="mt-3 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await splitObservation(obs.id, rows);
              setRows([blank(), blank()]);
              setExpanded(true);
              setEditing(false);
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Could not split observation.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            Each finding starts its own investigation under {caseLabel(obs)}.
            The original case stays open with its current stage and evidence.
          </p>
          <fieldset disabled={busy} className="space-y-3">
            {rows.map((r, i) => (
              <div
                key={i}
                className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-4 [&_select]:w-full [&_select]:rounded [&_select]:border [&_select]:p-2"
              >
                <label className="col-span-full">
                  Finding {i + 1}
                  <textarea
                    required
                    maxLength={3000}
                    className="block w-full rounded border p-2"
                    value={r.description}
                    onChange={(e) => change(i, { description: e.target.value })}
                  />
                </label>
                <label>
                  Category
                  <select
                    value={r.category}
                    onChange={(e) =>
                      change(i, {
                        category: e.target.value as Finding["category"],
                      })
                    }
                  >
                    {[
                      "Unsafe Act",
                      "Unsafe Condition",
                      "Safe Act",
                      "Near Miss",
                      "Environmental",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Risk
                  <select
                    value={r.severity}
                    onChange={(e) =>
                      change(i, {
                        severity: e.target.value as Finding["severity"],
                      })
                    }
                  >
                    {["Low", "Medium", "High", "Critical"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Investigator
                  <select
                    required
                    value={r.assigneeId}
                    onChange={(e) => change(i, { assigneeId: e.target.value })}
                  >
                    <option value="">Choose investigator</option>
                    {users
                      .filter((u) => u.status !== "deactivated")
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Investigation due
                  <input
                    className="block w-full rounded border p-2"
                    required
                    type="datetime-local"
                    value={r.targetDate}
                    onChange={(e) => change(i, { targetDate: e.target.value })}
                  />
                </label>
                {rows.length > 2 && (
                  <button
                    type="button"
                    className="text-left text-red-700"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  >
                    Remove finding
                  </button>
                )}
              </div>
            ))}
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-4">
              <button
                type="button"
                className="text-blue-700"
                onClick={() => setRows([...rows, blank()])}
              >
                + Add finding
              </button>
              <button type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button className="rounded bg-blue-700 px-4 py-2 text-white">
                {busy ? "Saving…" : "Create sub-observations"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
