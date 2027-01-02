"use client";
import { useEffect, useState, type ElementType } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-provider";
import { canManageLeave } from "@/lib/leave-register";
import { ArrowUpRight, FileText } from "lucide-react";
import {
  Command,
  CommandInput,
  CommandEmpty,
  CommandList,
  CommandItem,
  CommandGroup,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const groups: Record<string, string> = {
  "/manpower-list": "People & planning",
  "/driver-list": "Resources",
  "/vehicle-usage-summary": "Resources",
  "/inventory-database": "Resources",
  "/consumables": "Resources",
  "/ppe-stock": "Resources",
  "/igp-ogp": "Resources",
  "/delivery-notes": "Resources",
  "/tp-certification": "Resources",
  "/damage-reports": "Resources",
  "/inspections": "Resources",
  "/activity-tracker": "Reports & tools",
  "/reports": "Reports & tools",
  "/service-codes": "Resources",
  "/dashboard": "Workspace",
  "/ehs": "Workspace",
  "/my-requests": "Workspace",
  "/management-requests": "Workspace",
  "/tasks": "Workspace",
  "/job-schedule": "Operations",
  "/job-record": "Operations",
  "/job-progress": "Operations",
  "/project-management": "Operations",
  "/purchases": "Resources",
  "/store-inventory": "Resources",
  "/equipment-status": "Resources",
  "/vehicle-status": "Resources",
  "/planner": "People & planning",
  "/manpower": "People & planning",
  "/accommodation": "People & planning",
  "/observation-reports": "Reports & tools",
  "/downloads": "Reports & tools",
  "/vendor-management": "Reports & tools",
  "/performance": "Reports & tools",
  "/achievements": "Reports & tools",
  "/account": "Preferences",
  "/help": "Preferences",
};
export const area = (href: string) =>
  groups["/" + href.split(/[?#]/)[0].split("/")[1]] || "Workspace";
type Entry = {
  label: string;
  href: string;
  icon: ElementType;
  notificationCount?: number;
};
export function useNestedPages() {
  const { user, can } = useAuth();
  const items: Entry[] = [];
  function add(
    href: string,
    label: string,
    visible: boolean | undefined = true,
  ) {
    if (visible && !items.some((i) => i.href === href))
      items.push({ href, label, icon: FileText });
  }
  add(
    "/manpower-list",
    "Manpower List",
    !!(
      can.manage_manpower_list ||
      can.view_manpower_list ||
      can.view_all ||
      can.view_recruitment_sheet
    ),
  );
  add(
    "/manpower-list/recruitment",
    "Recruitment Sheet",
    !!can.view_recruitment_sheet,
  );
  add("/manpower-list/agreement-register","Agreement Register",can.access_agreement_register);
  add(
    "/manpower-list/leave-register",
    "Leave Register",
    canManageLeave(user?.role),
  );
  add(
    "/vehicle-usage-summary",
    "Vehicle Usage Summary",
    !!(can.manage_vehicle_usage || can.view_all),
  );
  add("/vendor-review","Vendor Review", !!(user?.role==="Admin"||can.review_vendors||can.manage_vehicle_usage));
  add("/driver-list", "Driver List", !!(can.view_all || can.manage_vehicles));
  add(
    "/inventory-database",
    "Inventory Database",
    !!(can.view_inventory_database || can.view_all),
  );
  add(
    "/consumables",
    "Consumables",
    !!can.view_all ||
      [
        "Admin",
        "Project Coordinator",
        "Document Controller",
        "Store in Charge",
        "Assistant Store Incharge",
      ].includes(user?.role || ""),
  );
  add("/ppe-stock", "PPE Stock", !!(can.manage_ppe_stock || can.view_all));
  add("/igp-ogp", "IGP/OGP Register", !!(can.manage_igp_ogp || can.view_all));
  add("/delivery-notes", "Delivery Notes", !!can.manage_delivery_notes);
  add(
    "/tp-certification",
    "TP Certification Lists",
    !!can.manage_tp_certification,
  );
  add(
    "/damage-reports",
    "Damage Reports",
    !!(can.manage_inventory || can.view_all),
  );
  add(
    "/inspections",
    "Inventory Inspections",
    !!(can.perform_inventory_inspection || can.view_all),
  );
  add(
    "/activity-tracker",
    "Activity Tracker",
    !!(can.view_activity_logs || can.view_all),
  );
  add("/reports", "Task Reports");
  add("/incident-reporting", "Report Incident");
  add(
    "/service-codes",
    "Service Codes",
    "manage_service_codes" in can && !!can.manage_service_codes,
  );
  add("/purchases#register", "Purchase Register");
  add("/purchases#quotations", "Price Comparison");
  add(
    "/delivery-notes#inward",
    "Inward Delivery Notes",
    !!can.manage_delivery_notes,
  );
  add(
    "/delivery-notes#outward",
    "Outward Delivery Notes",
    !!can.manage_delivery_notes,
  );
  add("/vendor-management#vendors", "Vendor List", !!can.manage_vendors);
  add("/vendor-management#payments", "Vendor Payments", !!can.manage_vendors);
  add(
    "/management-requests#archived",
    "Archived Management Requests",
    !!can.manage_directives,
  );
  add(
    "/management-requests#active",
    "Active Management Requests",
    !!can.manage_directives,
  );
  add(
    "/vehicle-status?tab=documents",
    "Vehicle Documents",
    !!can.manage_vehicles,
  );
  if (can.view_job_progress || can.view_all) {
    add("/job-progress#timesheets", "Timesheet Tracker");
    add("/job-progress#documents", "Document Tracker");
  }
  if (can.access_ehs_portal)
    for (const [slug, name] of Object.entries({
      observations: "Safety Observations",
      audits: "Audits & Inspections",
      incidents: "Incident Management",
      "risk-assessments": "Risk Assessments",
      trainings: "Safety Trainings",
      documents: "Safety Library",
      "documents/register": "Case Document Register",
      analytics: "EHS Analytics",
      support: "Safety Support",
    }))
      add("/ehs/" + slug, name);
  add("/account#profile", "My profile");
  add("/account#users", "Users", !!can.manage_users);
  add(
    "/account#roles",
    "Roles & permissions",
    !!can.manage_roles || user?.role === "Admin",
  );
  add("/account#projects", "Projects", !!can.manage_projects);
  add("/account#unlocks", "Unlock requests", !!can.manage_user_lock_status);
  add("/account#feedback", "Feedback", !!can.manage_feedback);
  add("/account#branding", "Branding", !!can.manage_branding);
  add(
    "/account#decoration",
    "Appearance",
    user?.role === "Admin" || user?.role === "Project Coordinator",
  );
  return items;
}
export function PageFinder({ items: base }: { items: Entry[] }) {
  const nested = useNestedPages();
  const items = [
    ...base,
    ...nested.filter((i) => !base.some((b) => b.href === i.href)),
  ];
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const show = () => setOpen(true);
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== "k" ||
        e.altKey ||
        e.shiftKey
      )
        return;
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]',
        ) ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable="true"]'))
      )
        return;
      e.preventDefault();
      show();
    };
    window.addEventListener("aries:find-page", show);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("aries:find-page", show);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="portal-finder">
        <DialogTitle className="sr-only">Find a page</DialogTitle>
        <DialogDescription className="sr-only">
          Search available pages and press Enter to open one.
        </DialogDescription>
        <Command label="Find a page">
          <CommandInput placeholder="Find a page or section…" />
          <CommandList>
            <CommandEmpty>No pages match your search.</CommandEmpty>
            {Array.from(new Set(items.map((i) => area(i.href)))).map(
              (group) => (
                <CommandGroup heading={group} key={group}>
                  {items
                    .filter((i) => area(i.href) === group)
                    .map((item) => (
                      <CommandItem
                        key={item.href}
                        value={item.label + " " + item.href + " " + group}
                        onSelect={() => {
                          setOpen(false);
                          if (
                            item.href.includes("#") &&
                            location.pathname === item.href.split("#")[0]
                          ) {
                            location.hash = item.href.split("#")[1];
                            window.dispatchEvent(new Event("hashchange"));
                          } else router.push(item.href);
                        }}
                      >
                        <item.icon size={17} />
                        <span>{item.label}</span>
                        {!!item.notificationCount && (
                          <b>{item.notificationCount}</b>
                        )}
                        <ArrowUpRight size={15} />
                      </CommandItem>
                    ))}
                </CommandGroup>
              ),
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
