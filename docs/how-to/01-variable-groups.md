# How to: set up variable groups for deployment notifications

This guide sets up the variables the **Deployment Notification for Dynamics 365** task reads by default, so the task can be added to any release or stage **without editing its inputs**.

It uses three layers. Each layer is one or more variable groups in **Pipelines → Library**.

| Layer | Example name | Scope | Changes |
|---|---|---|---|
| Customer / tenant | `CONTOSO - Notify` | Whole release | Rarely |
| Secrets (Azure Key Vault) | `CONTOSO - Notify Secrets` | Whole release | When the secret is rotated |
| Environment (one per environment) | `CONTOSO - Env - UAT`, `CONTOSO - Env - PROD` | Only the stage of that environment | When the environment is created or its URL changes |

> **Rule:** each variable lives in exactly one layer. Do not repeat a name across groups or in the release itself, so you never depend on precedence rules to know which value wins.

---

## Variables read by the task

| Variable | Layer | Required | Example | Used for |
|---|---|---|---|---|
| `NotifyFrom` | Customer | Yes (email) | `d365admin@contoso.com` | Mailbox that sends the email (Graph) / From (SMTP) |
| `NotifyTimeZone` | Customer | No (UTC) | `Australia/Sydney` | IANA time zone for all times in the message |
| `LogoUrl` | Customer | No | `https://cdn.example.com/logo.png` | Logo in the email header. PNG or JPG only (Outlook does not render SVG) |
| `NotifyCc` | Customer | No | `it-team@contoso.com` | Always in copy (e.g. IT team) |
| `GraphTenantId` | Customer | Yes (Graph, or Teams with Entra ID) | `00000000-0000-0000-0000-000000000000` | Microsoft Entra tenant |
| `GraphClientId` | Customer | Yes (Graph, or Teams with Entra ID) | `00000000-0000-0000-0000-000000000000` | App registration with **Mail.Send** (application) |
| `GraphSecretId` | Secrets | Yes (Graph, or Teams with Entra ID) | — | Client secret of the app registration |
| `TeamsWebhookUrl` | Secrets | Yes (Teams) | — | Power Automate webhook URL. See [03 – Teams](03-teams.md) |
| `EnvironmentName` | Environment | No (stage name) | `UAT` | Subject and body |
| `EnvironmentUrl` | Environment | No | `https://contoso-uat.sandbox.operations.dynamics.com/` | Link in the body |
| `Branch` | Environment | No (build branch) | `DEV` | Branch shown in the body |
| `NotifyTo` | Environment | Yes (email) | `uat-testers@contoso.com` | Recipients for this environment |

Other deployment variables that differ per environment (for example `crmUrl` used by the Power Platform tasks) belong in the **environment** layer too.

Multiple addresses: separate with `;` or `,`.

---

## Step 1 – Secrets group (Azure Key Vault)

1. **Pipelines → Library → + Variable group**.
2. Name: `CONTOSO - Notify Secrets`.
3. Turn on **Link secrets from an Azure key vault as variables**, choose the Azure service connection and the key vault, and **Authorize**.
4. **+ Add** and select the client secret of the Graph app registration.
5. **Save**.

**Secret name:** a Key Vault–linked group exposes each secret under **its Key Vault name**. The task looks for `GraphSecretId`:

- Name the secret `GraphSecretId` in Key Vault (recommended), **or**
- keep your name and set the task input *Client secret* to `$(<your-secret-name>)`.

Key Vault names allow only letters, digits and hyphens.

The Teams webhook URL is a secret too: add it to the same Key Vault as `TeamsWebhookUrl` and select it in this group (only when you use Teams).

## Step 2 – Customer group

1. **Pipelines → Library → + Variable group**.
2. Name: `CONTOSO - Notify`. Leave the Key Vault toggle **off**.
3. Add the variables:

   | Name | Value |
   |---|---|
   | `NotifyFrom` | sender mailbox |
   | `NotifyTimeZone` | e.g. `Australia/Sydney` |
   | `LogoUrl` | PNG/JPG URL (optional) |
   | `NotifyCc` | optional |
   | `GraphTenantId` | tenant ID |
   | `GraphClientId` | app (client) ID |

4. **Save**.

## Step 3 – One environment group per environment

1. **Pipelines → Library → + Variable group**.
2. Name: `CONTOSO - Env - <ENV>`, e.g. `CONTOSO - Env - UAT`.
3. Add the variables:

   | Name | Value |
   |---|---|
   | `EnvironmentName` | e.g. `UAT` |
   | `EnvironmentUrl` | F&O URL |
   | `Branch` | e.g. `DEV` |
   | `NotifyTo` | recipients for this environment |
   | `crmUrl` (or other deployment variables) | environment-specific values |

4. **Save**.
5. For the next environment, use **Clone** on the group and change the values.

## Step 4 – Link the groups to the release

In the release definition → **Variables → Variable groups → Link variable group**:

| Group | Variable group scope |
|---|---|
| `CONTOSO - Notify` | **Release** |
| `CONTOSO - Notify Secrets` | **Release** |
| `CONTOSO - Env - <ENV>` | **Stages** → only the stage of that environment |

Then, under **Pipeline variables**, delete any variable that now comes from a group (for example `GraphClientId`, `GraphSecretId`, `EnvironmentName`, `EnvironmentUrl`, `Branch`, `crmUrl`). Release variables take precedence over variable groups, so leftovers would silently override the group values.

**Save** the release.

> **Classic releases take a snapshot of the variables when the release is created.** After you change, add or link a variable group, choose **Create release**. *Redeploy* of an existing release keeps the old values.

## Step 5 – Use the task

Add one **Deployment Notification for Dynamics 365** task at the start of the job, before the deployment tasks, and leave all inputs at their defaults (mode **Started + Finished**). Nothing else is needed.

If a variable is missing, the task logs a warning naming the variable, for example:

```
'To' is empty. Define the pipeline variable 'NotifyTo' (e.g. in a variable group) or fill the 'To' input.
```

## Permissions

- **Library → Security**: the release pipelines must be allowed to use the groups. In classic releases, linking the group from the release definition is enough for users with the *Administrator* or *User* role on the group.
- **Key Vault**: the Azure service connection needs *Get* and *List* on secrets.

## Checklist for a new environment

- [ ] Clone `CONTOSO - Env - <existing>` → `CONTOSO - Env - <NEW>` and update values
- [ ] Link it to the new stage only
- [ ] Add the notification task (or the task group) to the stage
- [ ] Run a deployment and check the *Started* and *Completed* emails
