# Agreement Register access

Account → Roles & permissions → Agreement Register permissions lets the designated portal administrator grant and revoke individual access. Confirm the employee email independently. A grant permits viewing, editing and exporting the whole register. Changing role or email invalidates the grant. Revoke and grant again after verifying the change.

The portal uses a one-time email code and an eight-hour secure cookie. No Firebase user account or Firebase password is needed. The current portal role and browser ID alone are insufficient to establish identity.

## Release setup

Configure server-only variables AGREEMENT_ADMIN_ID and AGREEMENT_ADMIN_EMAIL for the trusted Admin portal account. Set AGREEMENT_SERVICE_ACCOUNT to server-side service account JSON using the deployment secret manager. Confirm RESEND_API_KEY and GMAIL_USER use an approved sender. Never put these secrets in client variables or source control.

Confirm the production database denies root access. Merge only the three server-only branches agreementPortal, agreementAccess and privateAgreements into the current live rules. Retain unrelated application rules. Verify that no direct client can read or write these branches. Existing agreements stay in privateAgreements. Review any prior grants manually. Test grant, email verification, save, reload and revocation using synthetic accounts before release.
