# Deployment Notification for Dynamics 365 – Azure DevOps extension

Azure Pipelines task that sends **deployment started / completed / failed** notifications with the real maintenance window, work items and changesets. Email via Microsoft Graph or SMTP, or Microsoft Teams.

User documentation: [overview.md](overview.md) (also the Marketplace page).
How-to guides: [docs/](docs/README.md).

Credits for the prior work and tools this extension builds on: [CREDITS.md](CREDITS.md).

## Repository layout

```
vss-extension.json                     Extension manifest
overview.md                            Marketplace page
images/icon.png                        Extension icon (128x128)
tasks/D365DeploymentNotificationV1/
  task.json                            Task definition (inputs, Node 20 handler)
  src/                                 TypeScript sources
    index.ts                           Entry point
    devops.ts                          Azure DevOps REST (baseline, work items, changes)
    render.ts                          Handlebars rendering
    senders.ts                         Graph / SMTP / Teams
    time.ts                            Time zone formatting
    tests/                             Mocha unit tests
  templates/default.hbs                Default email template
azure-pipelines.yml                    CI: build, test, package, publish
scripts/package.sh                     Local build + package
```

## Build and test

```bash
cd tasks/D365DeploymentNotificationV1
npm ci
npm test
```

## Package

```bash
./scripts/package.sh          # produces out/*.vsix
```

## Publish

1. Create a publisher at <https://marketplace.visualstudio.com/manage> (ID must match `publisher` in `vss-extension.json`).
2. Share the private extension with the test organisation:
   ```bash
   npx tfx-cli extension publish --vsix out/<file>.vsix --share-with <organisation> --auth-type pat -t <token>
   ```
3. Install it in the organisation, test, and when ready set `"public": true` (requires a verified publisher).

The `azure-pipelines.yml` pipeline automates steps 2–3 with a Marketplace service connection.

## Before the first publish

- Publisher ID: `franciscosilvajr`.
- Add a `LICENSE` file.
