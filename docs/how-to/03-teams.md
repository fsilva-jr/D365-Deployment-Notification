# How to: send deployment notifications to Microsoft Teams

The task posts an **Adaptive Card** to a Teams channel or group chat through a **Power Automate** flow that starts with the trigger *When a Teams webhook request is received*.

Each card shows the title (green for completed, red for failed), subject, environment (with link), build, start / expected end or end / duration, who triggered it, up to 30 work items, and an **Open release** button.

---

## Step 1 – Choose the account that owns the flow

The flow runs as its owner: the owner must be a **member of the channel or group chat**, and messages are posted by the *Flow bot* on its behalf.

Use a **service account** (for example the mailbox that already sends deployment emails), not a personal account, so the flow does not stop when someone leaves. Add yourself as **co-owner** of the flow so you can edit it without the service account.

## Step 2 – Create the flow

Teams *Workflows* app (if available): **⋯ → Workflows → Post to a channel / Post to a chat when a webhook request is received**.

If the Workflows app is not available in your tenant, create the same flow in Power Automate:

1. <https://make.powerautomate.com> → check the **Default** environment.
2. **Create → Instant cloud flow → Skip**.
3. Trigger: **When a Teams webhook request is received** (search for *webhook*).
   Do **not** use *When an HTTP request is received* (Request connector): it is premium.
4. **Who can trigger the flow?** – see Step 3.
5. Action: **Post card in a chat or channel**
   - *Post as*: **Flow bot**
   - *Post in*: **Channel** (choose team and channel) or **Group chat** (choose the chat)
   - *Adaptive Card*: expression `triggerBody()?['attachments']?[0]?['content']`
6. **Save**. Copy the URL shown in the trigger (*HTTP URL*).

## Step 3 – Authentication of the webhook

The trigger offers:

| Option | Task setting *Webhook authentication* |
|---|---|
| **Any user in my tenant** | **Microsoft Entra ID** (default) |
| **Specific users in my tenant** (recommended) | **Microsoft Entra ID** – add the **Object ID of the app's Enterprise application (service principal)** to the allowed users |
| **Anyone** (legacy, may be disabled by your admin) | **None** |

With **Microsoft Entra ID**, the task gets a client-credentials token for the Power Automate service (`https://service.flow.microsoft.com/`) using the same app registration as Graph email (`GraphTenantId`, `GraphClientId`, `GraphSecretId`) and sends it as `Authorization: Bearer …`.

To find the Object ID for *Specific users*: **Microsoft Entra admin center → Enterprise applications →** your app → **Object ID** (not the Application ID, and not the object ID shown under *App registrations*).

## Step 4 – Store the webhook URL

Anyone with the URL can call the flow (subject to Step 3), so treat it as a secret:

- Variable `TeamsWebhookUrl`, marked **secret**, or
- a secret named `TeamsWebhookUrl` in the Key Vault–linked group.

Put it in the **customer** group for one destination, or in each **environment** group to post each environment to a different channel/chat (for example a technical group chat for test environments and an operations channel for production).

## Step 5 – Configure the task

In the notification task, set **Send via**:

| Send via | Result |
|---|---|
| **Email (Microsoft Graph) + Microsoft Teams** | Email to `NotifyTo`/`NotifyCc` and a card in Teams, from one task (recommended) |
| Microsoft Teams | Teams card only (`NotifyTo`/`NotifyCc` are ignored) |

*Webhook authentication*: **Microsoft Entra ID**. The *Webhook URL* input defaults to `$(TeamsWebhookUrl)`; the Entra ID inputs default to the Graph variables.

With a combination, every channel is attempted even if another fails; the task log then shows `Notification issue: sent via teams, but failed for graph: …`.

## Troubleshooting

| Symptom (task log) | Cause / fix |
|---|---|
| `Teams webhook failed: 401` / `403` | Trigger requires authentication: set *Webhook authentication* = Microsoft Entra ID. With *Specific users*, check the service principal Object ID |
| `Entra ID token request … failed` | Wrong tenant/client ID or expired client secret |
| Warning `'Webhook URL' is empty` and the Key Vault step logs only `Downloading secret value for: GraphSecretId.` | `TeamsWebhookUrl` exists in **another** linked group too (for example an empty variable left in the customer group). That definition wins and the Key Vault group does not download the secret. Keep the name in one group only and create a **new** release |
| `Teams webhook failed: 400` | The flow's *Adaptive Card* field does not use `triggerBody()?['attachments']?[0]?['content']` |
| Flow runs but nothing is posted | The flow owner is not a member of the chat/channel, or the flow's Teams connection expired (password change / MFA). Open the flow run history |
| Cannot post in a private channel | The Flow bot cannot post in private channels; use a standard channel or a group chat |
