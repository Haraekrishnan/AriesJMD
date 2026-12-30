# Agreement Register rollout

The private register uses a separate in-memory Firebase Auth session. Closing the register ends that session. The portal user ID alone cannot grant access.

## Setup for each environment

1. Enable Firebase Email/Password in the correct Firebase project. Provision individual accounts with verified email addresses matching the portal. Use independent passwords. Never copy credentials from the portal.
2. A trusted administrator must verify the person, role and employee scope independently. The register grants access to all agreements. Create a record at agreementAccess/<Firebase Auth UID> through the restricted Firebase console. Set active to true, portalId to the exact portal user ID and role to Admin, Project Coordinator or Document Controller. Client writes to this branch are denied. Set active to false immediately when access ends or the person changes role. Portal profile changes alone do not revoke Firebase access.
3. Merge only agreementAccess and privateAgreements from database.rules.json into a fresh copy of the target rules. Confirm the root denies reads and writes. Verify no other rules change. Do not replace production rules with staging rules.
4. Test with synthetic users and synthetic profiles on staging. Confirm denied access, valid sign-in, save, reload, Excel round trip, access revocation and stale edits. Staging requires a permitted source of sample profiles. Do not import production data.
5. Before rollout, inventory any old manpowerProfiles/<id>/agreements entries with an authorized administrator. Keep a restricted backup, validate ownership and dates, migrate privately and verify the counts before removing any old copies. The new register never reads the old public branch. Retire old clients that can still write there.
6. Keep real employee data out until the broader public manpower profile and portal account permissions have been remediated. This patch isolates agreement storage only. Employee lookup still depends on the existing profile directory.

## Testing

The local rules suite uses targaryen 3.1.0 as a standalone development dependency. Install it outside the app with npm install --prefix ../agreement-rule-check --ignore-scripts targaryen@3.1.0 and set NODE_PATH to the resulting node_modules folder. Run node --test tests/agreement-access.rules.cjs tests/agreement-sheet.test.cjs tests/leave-sheet.test.cjs tests/leave-register.test.cjs. The simulator does not substitute for a real sign-in and save on staging.
