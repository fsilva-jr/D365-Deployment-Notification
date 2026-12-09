# How to: add deployment notifications to a classic release

This guide configures a classic release stage that deploys a Dynamics 365 Finance & Operations package with the Power Platform tasks and sends **Started** and **Completed/Failed** notifications with **one task**.

Prerequisites:

- The extension is installed in the organization (**Organization settings → Extensions**).
- The variable groups from [01 – Variable groups](01-variable-groups.md) exist.

---

## Step 1 – Artifacts

Keep only the artifact that contains the deployable package, for example the build that produces `CloudDeployablePackage/TemplatePackage.dll`.

The notification task needs no scripts, templates or files from the repository: work items and changes are read from the Azure DevOps REST API with the job access token. Utility artifacts that existed only to build release notes can be removed.

## Step 2 – Variables

**Variables → Variable groups → Link variable group**:

| Group | Scope |
|---|---|
| `CONTOSO - Notify` | Release |
| `CONTOSO - Notify Secrets` (Key Vault) | Release |
| `CONTOSO - Env - <ENV>` | Only the stage of that environment |

Leave **Pipeline variables** empty. Values defined there override the groups.

## Step 3 – Tasks

Stage tasks, in this order:

| # | Task | Settings |
|---|---|---|
| 1 | **Deployment Notification for Dynamics 365** | Mode **Started + Finished**. *Send via*: email, Teams or both (see below). Leave every other input at its default |
| 2 | Power Platform Tool Installer | Defaults |
| 3 | Power Platform WhoAmI | *Environment URL*: `$(crmUrl)` |
| 4 | Power Platform Deploy Package | *Environment URL*: `$(crmUrl)`; *Package file*: path of the package in the artifact |

The notification task must be the **first** task of the job:

- When it runs it sends **Started** with the real start time and the expected end.
- When the job ends, its **post-job** step sends **Completed** or **Failed** automatically, based on the job status. No second task and no custom condition are needed.

Default input values and the variables they read:

| Input | Default |
|---|---|
| Environment name | `$(EnvironmentName)` (falls back to the stage name) |
| Environment URL | `$(EnvironmentUrl)` |
| Branch label | `$(Branch)` (falls back to the build's source branch) |
| Time zone | `$(NotifyTimeZone)` (falls back to UTC) |
| To / Cc | `$(NotifyTo)` / `$(NotifyCc)` |
| Logo URL | `$(LogoUrl)` |
| Tenant ID / Client ID / Client secret | `$(GraphTenantId)` / `$(GraphClientId)` / `$(GraphSecretId)` |
| Send as | `$(NotifyFrom)` |
| Teams webhook URL | `$(TeamsWebhookUrl)` |

*Send via* options:

| Option | Result |
|---|---|
| Email (Microsoft Graph) | Default |
| Email (SMTP) | Any SMTP server |
| Microsoft Teams | Adaptive Card only; `NotifyTo`/`NotifyCc` are ignored |
| Email (Graph) + Microsoft Teams | Both from one task. If one channel fails, the other is still sent and the warning names the failed channel |
| Email (SMTP) + Microsoft Teams | Same, with SMTP |

Teams setup: [03 – Teams](03-teams.md).

> Task defaults are applied when the task is **added**. A task added with an older version of the extension keeps its saved values: remove it and add it again to pick up new defaults.

**Save** the release.

## Step 4 – Test without deploying

1. Disable **Power Platform Deploy Package** (select the task → clear **Enabled**) and **Save**.
2. **Create release** and deploy the stage. Always create a **new** release after changing variables or variable groups: a classic release keeps the values from when it was created.
3. Two emails arrive a few seconds apart:
   - `[<EnvironmentName>] Deployment started - <build>`
   - `[<EnvironmentName>] Deployment completed - <build>`
4. Check in both: environment name and URL, branch, times in the expected time zone, logo, release link.
5. Optional – failure path: add a **PowerShell** task with the inline script `exit 1` after the notification task, run again and check `ACTION REQUIRED: [<EnvironmentName>] Deployment failed - <build>`. Remove the task afterwards.
6. Enable **Power Platform Deploy Package** again and **Save**.

## What the emails contain

| Email | Content |
|---|---|
| Started | Start time, expected end (start + *Expected duration*), build, branch, release link, work items and changes since the last successful deployment to the stage |
| Completed | Start, end, duration, build, branch, release link, work items and changes |
| Failed | Start, failure time, duration, build, branch, link to the release logs. High importance |

Work items and changes are compared with the **last successful deployment to the same stage**:

- First deployment to a stage: items associated with the current build.
- Same build as the last successful deployment: the email says it is a redeployment.
- *Partially succeeded* deployments count as deployed; failed, cancelled and in-progress ones are skipped.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Warning `'<input>' is empty. Define the pipeline variable '<Variable>'…` | The variable is missing or the group is not linked to the stage |
| No email, task shows a warning | Open the task log: the warning (`Notification issue: …`) contains the Graph/SMTP/Teams error. A notification never fails the deployment and never marks it *partially succeeded* |
| Variable changes have no effect | The release was created before the change. **Create release** again; *Redeploy* keeps the old snapshot |
| `Release notes unavailable: … 401/403` | The project's Build Service identity needs read access to work items |
| Times in UTC | `NotifyTimeZone` not set, or not a valid IANA name (the log shows `Invalid time zone …`) |
| Logo missing | Use a PNG/JPG URL; Outlook does not display SVG. Some clients block external images until the user allows them |
| Display name shows the mode | Rename the task (*Display name*) to any text |
