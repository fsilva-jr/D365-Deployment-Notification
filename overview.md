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

## Quick start (classic release)

1. **Started** – add the task before the deployment tasks, mode *Started*.
2. **Finished** – add the task after the deployment tasks, mode *Finished (auto)*, and set **Control options → Run this task → Even if a previous task has failed, even if the deployment was cancelled**.

## Quick start (YAML)

```yaml
steps:
- task: D365DeploymentNotification@1
  displayName: Notify deployment started
  inputs:
    mode: started
    channel: graph
    environmentName: PROD
    environmentUrl: https://contoso.operations.dynamics.com/
    branchLabel: $(Branch)            # optional, defaults to the build's source branch
    timeZone: Australia/Sydney
    expectedDurationMinutes: 120
    to: d365-users@contoso.com
    graphTenantId: $(GraphTenantId)
    graphClientId: $(GraphClientId)
    graphClientSecret: $(GraphClientSecret)
    graphFrom: d365admin@contoso.com

# ... deployment steps ...

- task: D365DeploymentNotification@1
  displayName: Notify deployment finished
  condition: always()
  inputs:
    mode: finished
    # same inputs as above
```

## Microsoft Graph setup

1. Register an app in Microsoft Entra ID.
2. Add the **Mail.Send** *application* permission for Microsoft Graph and grant admin consent.
3. Recommended: restrict the app to the sender mailbox with an Exchange Online application access policy.
4. Store the client secret in a secret pipeline variable or variable group.

## Microsoft Teams setup

Create a Workflows flow **"Post to a channel when a webhook request is received"** and paste its URL in *Webhook URL* (use a secret variable).

## Custom templates

The template is [Handlebars](https://handlebarsjs.com/). Available fields:

`mode`, `isStarted`, `isCompleted`, `isFailed`, `title`, `accentColor`, `environmentName`, `environmentUrl`, `logoUrl`, `buildNumber`, `branch`, `releaseName`, `releaseUrl`, `requestedFor`, `reason`, `startTime`, `expectedEndTime`, `endTime`, `duration`, `workItems[]` (`id`, `type`, `title`, `state`, `url`), `changes[]` (`displayId`, `message`, `author`), `workItemsTruncated`, `changesTruncated`, `releaseNotesError`.

The same fields can be used in the *Subject* input, e.g. `{{environmentName}} deployment {{mode}} - {{buildNumber}}`.

## Permissions

The task reads builds, releases and work items with the job access token. The project's **Build Service** identity needs read access to work items.

## Notes

- Use a PNG or JPG logo: Outlook does not display SVG images.
- Logging the start time relies on the *Started* and *Finished* tasks running in the same job.
