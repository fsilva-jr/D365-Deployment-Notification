# Changelog

## 1.4.4

- Version bump to publish again after 1.4.3. No functional changes.

## 1.4.3

- Fix: Teams webhook URLs signed with a SAS signature (`sig=`, trigger set to *Anyone*) no longer get an Entra ID token as well. Power Automate rejected the double authentication with 401 `DirectApiRequestHasMoreThanOneAuthorization`.

## 1.4.2

- First version published from GitHub Actions with Marketplace Trusted Publishing (`.github/workflows/publish.yml`, OIDC, no PAT). No functional changes.

## 1.4.1

- MIT license (`LICENSE`, shown on the Marketplace page).
- Marked as **Preview** on the Marketplace.
- Marketplace screenshots with sample data (Contoso), generated from the real template and Teams card by `scripts/screenshots`.
- How-to 05: publishing on the Marketplace.

## 1.4.0

- Runs on **Node 24** where the agent supports it (Node 20 kept as fallback). `azure-pipelines-task-lib` 5.x.
- Security: Nodemailer 6.x → 10.x (fixes several high-severity advisories in the SMTP path). `npm audit` reports 0 vulnerabilities for runtime dependencies.
- A notification problem is now reported as a **warning** and the task ends *Succeeded*. Before, the main step ended *SucceededWithIssues*, which marked the whole deployment *partially succeeded*.
- Baseline for work items and changes: *partially succeeded* deployments now count as the last deployment to the stage.
- An invalid time zone no longer blocks the notification: the task warns and uses UTC.
- Help texts: `GraphSecretId` and `TeamsWebhookUrl` defaults, Teams chats as well as channels.
- CI pipeline uses the versions in the manifest instead of overriding them.
- Docs: `TeamsWebhookUrl` in the variable table, classic release variable snapshot, *Send via* options, privacy and limitations, how to release a new version.

## 1.3.0

- *Send via* combinations: Email (Graph) + Teams, Email (SMTP) + Teams. Every channel is attempted even if another fails.

## 1.2.0

- Teams webhook with Microsoft Entra ID authentication (triggers restricted to the tenant).

## 1.1.x

- Single task: *Started + Finished* mode with a post-job step for Completed/Failed.
- Inputs default to conventional variables (`NotifyTo`, `EnvironmentName`, `GraphSecretId`, …).
- MTXN icons; plain default task name.

## 1.0.x

- First version: Started/Completed/Failed email via Graph or SMTP, work items and changes since the last successful deployment.
- Fixes: release notes in classic release jobs, TFVC changeset prefix, optional Branch label.
