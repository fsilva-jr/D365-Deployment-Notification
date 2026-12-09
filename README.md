# Deployment Notification for Dynamics 365 – Azure DevOps extension

Azure Pipelines task that sends **deployment started / completed / failed** notifications with the real maintenance window, work items and changesets. Email via Microsoft Graph or SMTP, or Microsoft Teams.

User documentation: [overview.md](overview.md) (also the Marketplace page).
How-to guides: [docs/](docs/README.md).

Changes per version: [CHANGELOG.md](CHANGELOG.md).

Credits for the prior work and tools this extension builds on: [CREDITS.md](CREDITS.md).

## Repository layout

```
vss-extension.json                     Extension manifest
overview.md                            Marketplace page
images/icon.png                        Extension icon (128x128)
images/screenshots/                    Marketplace screenshots (sample data)
tasks/D365DeploymentNotificationV1/
  task.json                            Task definition (inputs, Node 24 + Node 20 handlers)
  src/                                 TypeScript sources
    index.ts                           Main step (Started, or the selected mode)
    post.ts                            Post-job step (Completed / Failed in single-task mode)
    notify.ts                          Shared flow: inputs, times, release notes, channels
    devops.ts                          Azure DevOps REST (baseline, work items, changes)
    render.ts                          Handlebars rendering
    senders.ts                         Graph / SMTP / Teams
    time.ts                            Time zone formatting
    types.ts                           Shared types
    tests/                             Mocha unit tests
  templates/default.hbs                Default email template
docs/                                  How-to guides (variable groups, release, Teams, LCS)
CREDITS.md                             Prior work and third-party components
azure-pipelines.yml                    CI: build, test, package, publish (optional)
.github/workflows/publish.yml          Publish via GitHub Actions + Marketplace Trusted Publishing
scripts/package.sh                     Local build + package
scripts/screenshots/                   Regenerates the screenshots with sample data
LICENSE                                MIT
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

## Releasing a new version

1. Bump the version in **both** `vss-extension.json` and `task.json` (`Major.Minor.Patch`). The Marketplace rejects a version it already has, and agents only download a task when its version changes.
2. `./scripts/package.sh`
3. Marketplace → **Update** with the new `.vsix`.
4. Existing tasks keep their saved inputs; new input defaults apply only to tasks added after the update.

## License

[MIT](LICENSE)

Marketplace publishing (versions, Preview, screenshots, going public): [docs/how-to/05-marketplace-publishing.md](docs/how-to/05-marketplace-publishing.md).
