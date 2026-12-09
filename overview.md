# Deployment Notification for Dynamics 365

Tell your users when an environment goes down for a deployment, when it is back, and what changed.

One task, three notifications:

| Notification | When | Content |
|---|---|---|
| **Started** | Before the deployment | Actual start time and expected end, in your time zone |
| **Completed** | After a successful deployment | Start, end and duration, work items and changes deployed |
| **Failed** | After a failed or cancelled deployment | Start, failure time, link to the logs |

Built for Dynamics 365 Finance & Operations release pipelines, but works with any classic release or YAML pipeline.

## Features

- **Real maintenance window** – times are taken when the task runs and shown in any IANA time zone, with daylight saving handled (e.g. AEST/AEDT).
- **Release notes built in** – work items (type, id, title, state, link) and changesets/commits since the **last successful deployment to the same stage**. No extra release-notes task or script needed.
- **Email via Microsoft Graph or SMTP**, or an **Adaptive Card in Microsoft Teams**.
- **Customisable** – default HTML template included; bring your own Handlebars template and subject.
- **Safe** – a notification problem never fails your deployment; the task completes with a warning instead.

## Quick start – one task, zero configuration

1. Create a **variable group** (Pipelines → Library) and link it to your release or pipeline:

   | Variable | Example | Notes |
   |---|---|---|
   | `NotifyTo` | `d365-users@contoso.com` | Recipients, `;` or `,` separated |
   | `NotifyCc` | | Optional |
   | `NotifyFrom` | `d365admin@contoso.com` | Mailbox used to send (Graph) |
   | `NotifyTimeZone` | `Australia/Sydney` | IANA time zone. Default: UTC |
   | `LogoUrl` | `https://…/logo.png` | Optional. PNG or JPG |
   | `GraphTenantId` | `00000000-…` | Microsoft Entra tenant |
   | `GraphClientId` | `00000000-…` | App registration with Mail.Send |
   | `GraphSecretId` | `••••` | **Mark as secret** |

2. Add these variables to each release/stage:

   | Variable | Example |
   |---|---|
   | `EnvironmentName` | `PROD` |
   | `EnvironmentUrl` | `https://contoso.operations.dynamics.com/` |
   | `Branch` | `main` (optional) |

3. Add **one** *Deployment Notification for Dynamics 365* task at the start of the job, before the deployment tasks. Leave every input at its default.

The task sends **Started** when it runs and **Completed** or **Failed** automatically when the job ends (post-job step). Every input can still be set explicitly; an input whose variable does not exist falls back to its default.

### Two separate tasks (optional)

Prefer explicit steps? Use mode **Started** before the deployment and mode **Finished (auto)** after it, with *Run this task: Even if a previous task has failed, even if the deployment was cancelled* (`condition: always()` in YAML).

## Quick start (YAML)

```yaml
variables:
- group: D365 Notifications
- name: EnvironmentName
  value: PROD
- name: EnvironmentUrl
  value: https://contoso.operations.dynamics.com/

steps:
- task: D365DeploymentNotification@1
  displayName: Deployment notification
# ... deployment steps ...
```

## Microsoft Graph setup

1. Register an app in Microsoft Entra ID.
2. Add the **Mail.Send** *application* permission for Microsoft Graph and grant admin consent.
3. Recommended: restrict the app to the sender mailbox with an Exchange Online application access policy.
4. Store the client secret in a secret pipeline variable or variable group.

## Microsoft Teams setup

Create a Power Automate flow with the trigger **When a Teams webhook request is received** and the action **Post card in a chat or channel**, and store its URL in the secret variable `TeamsWebhookUrl`. Triggers restricted to your tenant are supported: the task authenticates with the same Entra ID app as Graph email. See [docs/how-to/03-teams.md](https://github.com/fsilva-jr/D365-Deployment-Notification/blob/main/docs/how-to/03-teams.md).

## Custom templates

The template is [Handlebars](https://handlebarsjs.com/). Available fields:

`mode`, `isStarted`, `isCompleted`, `isFailed`, `title`, `accentColor`, `environmentName`, `environmentUrl`, `logoUrl`, `buildNumber`, `branch`, `releaseName`, `releaseUrl`, `requestedFor`, `reason`, `startTime`, `expectedEndTime`, `endTime`, `duration`, `workItems[]` (`id`, `type`, `title`, `state`, `url`), `changes[]` (`displayId`, `message`, `author`), `workItemsTruncated`, `changesTruncated`, `releaseNotesError`.

The same fields can be used in the *Subject* input, e.g. `{{environmentName}} deployment {{mode}} - {{buildNumber}}`.

## Permissions

The task reads builds, releases and work items with the job access token. The project's **Build Service** identity needs read access to work items.

## Notes

- Use a PNG or JPG logo: Outlook does not display SVG images.
- Logging the start time relies on the *Started* and *Finished* tasks running in the same job.

## Credits

This extension builds on prior work by others, including **Generate Release Notes (Crossplatform)** by Richard Fennell and the deployment notification email and release scripts created by the team behind the original Dynamics 365 release pipelines. See [CREDITS.md](https://github.com/fsilva-jr/D365-Deployment-Notification/blob/main/CREDITS.md).
