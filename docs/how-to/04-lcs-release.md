# How to: notifications in a Lifecycle Services (LCS) release

The notification task does not depend on how the package is deployed. It sends **Started** when it runs and **Completed/Failed** at the end of the job, so it works the same with the Power Platform tasks (unified developer experience) and with the **Dynamics Lifecycle Services Asset Upload / Asset Deployment** tasks.

Prerequisites: [01 – Variable groups](01-variable-groups.md) and the extension installed in the organization.

---

## Stage tasks

| # | Task | Notes |
|---|---|---|
| 1 | **Deployment Notification for Dynamics 365** | Mode **Started + Finished**; *Send via* as required (e.g. Email + Teams) |
| 2 | Install MSAL.PS (if required by your LCS tasks) | |
| 3 | Dynamics Lifecycle Services (LCS) Asset Upload | |
| 4 | Dynamics Lifecycle Services (LCS) Asset Deployment | **Wait for Completion: checked** |

## Wait for Completion is required

Without *Wait for Completion*, the Asset Deployment task only **starts** the deployment and finishes in seconds. The job ends and the **Completed** notification is sent while the environment is still being serviced.

With *Wait for Completion*:

- The job lasts as long as the LCS deployment, so **Completed** is sent when the environment is available again.
- If LCS reports a failure, the job fails and **Failed** is sent.

## Timeouts

LCS deployments can take hours. Set **Agent job → Timeout** above the longest expected deployment. If the job times out or is cancelled, the post-job step sends **Failed**.

## Expected duration

Set the task input **Expected duration (minutes)** to a realistic value for the environment (for example 180–240 for a sandbox). It is shown as *Expected end* in the Started notification.

## Work items and changes

Listed when the release's **primary artifact** is the build that produced the deployable package. If the release only deploys an existing LCS asset ID with no build artifact, the lists are empty and the notifications are still sent.

## Several Azure DevOps organizations

The extension is installed per organization:

1. Marketplace → extension → **Share/Unshare** → add the organization (private extensions).
2. In the organization: **Organization settings → Extensions → Shared → Install**.
3. Create the variable groups in the new project.
4. If the organization belongs to another Microsoft Entra tenant, it needs its own app registration with **Mail.Send** (application) and a sender mailbox in that tenant, and its own Teams webhook flow.
