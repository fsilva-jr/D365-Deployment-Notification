# How to: publish the extension on the Visual Studio Marketplace

This guide covers releasing a new version, the Marketplace page (Preview flag, license, screenshots) and making the extension public.

---

## Step 1 – Bump the version

Change the version in **both** files:

| File | Field |
|---|---|
| `vss-extension.json` | `"version": "1.4.1"` |
| `tasks/D365DeploymentNotificationV1/task.json` | `"version": { "Major": 1, "Minor": 4, "Patch": 1 }` |

- The Marketplace rejects a version it already has.
- Agents download a task only when its version changes, so a task change without a task version bump is not picked up.
- Add an entry to `CHANGELOG.md`.

## Step 2 – Package

```bash
./scripts/package.sh          # tests, prunes dev dependencies, creates out/<publisher>.<id>-<version>.vsix
```

`package.sh` packages without dev dependencies and restores them at the end.

## Step 3 – Update the extension (manual)

1. <https://marketplace.visualstudio.com/manage> → publisher `franciscosilvajr`.
2. Extension → **⋯ → Update** → select the `.vsix`.
3. Wait for *Verifying* to finish.
4. Organizations that already share and install the extension get the new version automatically.

Existing tasks in pipelines keep their saved inputs. New input defaults apply only to tasks added after the update. In classic releases, **create a new release** to use changed variables.

## Step 3 (alternative) – Publish from GitHub Actions with Trusted Publishing

Trusted Publishing lets GitHub Actions publish without a personal access token (PAT) or any stored secret. The workflow `.github/workflows/publish.yml` asks GitHub for an OIDC token, the Marketplace exchanges it for a credential valid for 15 minutes, and `tfx-cli` publishes with that credential.

### 3.1 Create the policy in the Marketplace

<https://marketplace.visualstudio.com/manage> → publisher → **Trusted Publishing** → **Create**:

| Field | Value | Why |
|---|---|---|
| Policy name | `GitHub Actions - publish.yml` | Any label |
| Provider | GitHub Actions | |
| Repository owner | `fsilva-jr` | GitHub user that owns the repository (not the email) |
| Repository | `D365-Deployment-Notification` | Repository name without the owner |
| Workflow | `publish.yml` | File name only, without `.github/workflows/` |
| Environment | `marketplace` | Must match `environment:` in the workflow. Only jobs in that GitHub environment can publish |

### 3.2 Create the GitHub environment

GitHub → repository → **Settings → Environments → New environment** → `marketplace`.

Optional: **Required reviewers** (yourself) so every publish waits for an approval, and **Deployment branches and tags** limited to `main` and tags `v*`.

### 3.3 Publish

1. Bump the versions (Step 1), commit and push to `main`.
2. Either push a tag `vX.Y.Z` equal to the version, or run **Actions → Publish extension → Run workflow** (optionally with organizations to share with).
3. The workflow checks that both versions match (and the tag, if any), runs the tests, packages, gets the Marketplace credential and publishes. The `.vsix` is kept as a run artifact.

```bash
git tag v1.4.1 && git push origin v1.4.1
```

Notes:

- `tfx-cli` has no `--oidc` option, so the workflow does the token exchange itself (the same exchange `vsce publish --oidc` does) and passes the credential to `tfx` as a token. The credential is masked in the logs.
- Each OIDC token can be exchanged only once and the credential expires after 15 minutes: the exchange runs right before publishing.
- A Trusted Publishing policy for a **private** repository must be used within 48 hours of being created; the first successful exchange activates it permanently.
- Error `Marketplace token exchange failed`: compare owner, repository, workflow file name and environment in the policy with the workflow run.

## Marketplace page

| Item | Where | Notes |
|---|---|---|
| Description page | `overview.md` (`content.details`) | Relative image paths work because `images/` is included with `addressable: true` |
| License | `LICENSE` (`content.license`) | MIT |
| Preview badge | `"galleryFlags": ["Preview"]` | Remove the flag when the extension is considered stable |
| Screenshots | `"screenshots"` in the manifest, files in `images/screenshots/` | Sample data only (see below) |
| Icon | `images/icon.png` | 128×128 PNG |

## Screenshots with sample data

Never publish screenshots of a real customer: names, environment URLs, release names and people must be fictional. The screenshots are generated from the **real** default template and Teams card with Contoso data:

```bash
cd tasks/D365DeploymentNotificationV1 && npm ci && npm run build && cd ../..
cd scripts/screenshots
npm install                       # adaptivecards + markdown-it, to render the Teams card
pip install playwright pillow     # once; then: python3 -m playwright install chromium
node gen.js                       # writes HTML to scripts/screenshots/out
python3 shot.py                   # writes images/screenshots/*.png (or: python3 shot.py /path/to/chrome)
```

Sample data lives in `scripts/screenshots/gen.js` (environment `CONTOSO-PROD`, people `Alex Wilber` / `Megan Bowen`). The logo is `contoso-logo.png`.

## Going public

1. **Verify the publisher**: Marketplace → publisher → *Details* → request verification. Microsoft checks the publisher's domain/identity and the extension's quality; it can take several days.
2. Set `"public": true` in `vss-extension.json`, bump the version, package and **Update**.
3. Keep `"galleryFlags": ["Preview"]` while testing continues.

Until then the extension stays **private**: share it with each organization under *Share/Unshare* in the publisher portal, then install it in that organization (**Organization settings → Extensions → Shared**).
