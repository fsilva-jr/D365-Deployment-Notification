# Credits and acknowledgements

This extension builds on ideas, tools and work created by other people. They deserve the credit for it.

## Prior work that inspired this extension

- **Generate Release Notes (Crossplatform)** by **Richard Fennell** (Black Marble) – Azure DevOps extension used in the release pipelines this project started from to build the list of work items and changesets included in a release, together with its companion release notes template (`release_html.md`) and data script (`GetReleaseData.ps1`). Its approach (comparing releases and rendering a Handlebars template) inspired the release notes in this extension.
  <https://marketplace.visualstudio.com/items?itemName=richardfennellBM.BM-VSTS-XplatGenerateReleaseNotes> · <https://github.com/rfennell/AzurePipelines>
- **Send email through Graph** by **GetShifting** – Azure DevOps task used in those pipelines to send the notifications through the Microsoft Graph API. The idea of sending through Microsoft Graph (Entra ID app registration with *Mail.Send*, no SMTP server) comes from this extension.
  <https://marketplace.visualstudio.com/items?itemName=getshifting.GraphEmail>

## Tools and documentation from Microsoft

- [azure-pipelines-task-lib](https://github.com/microsoft/azure-pipelines-task-lib) and [tfx-cli](https://github.com/microsoft/tfs-cli) – task runtime and packaging.
- [Power Platform Build Tools](https://github.com/microsoft/powerplatform-build-tools) and the [Dynamics 365 finance and operations tools](https://learn.microsoft.com/dynamics365/fin-ops-core/dev-itpro/dev-tools/pipeline-deploy-asset) – the deployment tasks this extension runs alongside.
- Microsoft Learn documentation for Azure DevOps extensions, Microsoft Graph `sendMail`, Power Automate webhook triggers and Microsoft Teams Adaptive Cards.

## Open-source libraries

| Library | License |
|---|---|
| [Handlebars.js](https://github.com/handlebars-lang/handlebars.js) | MIT |
| [Nodemailer](https://github.com/nodemailer/nodemailer) | MIT-0 |
| [azure-pipelines-task-lib](https://github.com/microsoft/azure-pipelines-task-lib) | MIT |

## Development

- The **"Environment Downtime Notification" email layout** (header, *What's happening?*, *Who does this affect?*, *Actions required by you*), which the default template keeps, was created by Francisco Silva with the assistance of **Perplexity** (AI).
- This extension was designed and tested by Francisco Silva (MTXN) and written with the assistance of **Claude** (Anthropic), as noted in the commit history.

If you recognise your work here and would like it credited differently, please open an issue.
