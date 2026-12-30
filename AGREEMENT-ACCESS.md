# Agreement Register role permission

Account → Roles & permissions → Edit role → Access Agreement Register enables viewing, editing, pasting and exporting. No individual grants, email codes for opening the register or implicit view-all override. The designated portal administrator manages roles. The Admin role also needs the checkbox to open the register.

The normal portal sign-in creates a server session valid for 24 hours. Users upgrading from the legacy password store must replace their previously exposed password once through Forgot password before accessing agreements or changing security settings. Password reset codes expire in ten minutes. The administrator can also reset staff passwords.

Keep agreementPortal and privateAgreements server-only. Protect role and identity writes. Preserve user preference writes. Keep the production service account and SMTP settings in server-only environment variables. Never deploy a complete staging rules file over production.
