---
sidebar_position: 2
title: VS Code Extension
description: Write and validate Miabi manifests and pipelines in VS Code, see what runs in your workspace, and plan, apply and deploy without leaving the editor.
---

# VS Code Extension

The official **Miabi extension** for Visual Studio Code helps you write and validate
[`miabi.io/v1` manifests](/cicd/manifest-reference) and [pipeline files](/cicd/pipelines),
shows what is running in your workspace, and lets you plan, apply and deploy from the editor.

- Marketplace: [`miabi-io.miabi`](https://marketplace.visualstudio.com/items?itemName=miabi-io.miabi)
- Source: [github.com/miabi-io/vscode-miabi](https://github.com/miabi-io/vscode-miabi)

Miabi parses manifests **strictly**: an unknown key is an error, not a silently ignored typo. Without an
editor that knows the schema, you only find out when you apply. The extension catches it as you type.

![Writing a manifest from a snippet, deploying a change from the editor, and opening a GitOps project's resource graph](/img/vscode/hero.gif)

## Install

Search for **Miabi** in the Extensions view, or run:

```bash
code --install-extension miabi-io.miabi
```

The [YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml), which does
the schema work, is installed with it.

Editing needs neither the CLI nor a sign-in: completion, validation and snippets work offline, in any
folder and in Restricted Mode. Everything that talks to a server goes through the
**[`miabi` CLI](/cicd/cli)**, so install it and sign in to plan, apply, deploy or browse your
workspace:

```bash
brew install miabi-io/tap/miabi
miabi login --server https://miabi.example.com
```

:::note No token in the editor
The extension stores no token and has no sign-in of its own. The CLI owns authentication and
[contexts](/cicd/cli), so the editor acts with the same identity, [role](/workspaces/roles-and-permissions)
and API key scopes as `miabi` in your terminal, and switching context in either is seen by both.
:::

## Quick start

Create `guestbook.yaml`, type `Application` and pick **Miabi Application**:

```yaml
apiVersion: miabi.io/v1
kind: Application
metadata:
  name: guestbook
spec:
  image: miabi/guestbook
  tag: "3.4.0"
  ports:
    - name: http
      container: 8080
      externalAccess: true
  healthcheck:
    type: http
    path: /healthz
  env:
    APP_NAME: Miabi Guestbook
```

Then use the **Deploy** lens above the resource.

## Writing manifests

### Completion and validation

Manifests, pipeline files (`kind: Pipeline`) and installer configs get completion, validation and hovers
with the same text as the [manifest reference](/cicd/manifest-reference). The schemas are
generated from Miabi's own parser types, so they always match what the server accepts.

There is one snippet per kind, listed by name (**Miabi Application**, **Miabi Route**, **Miabi Secret**
and so on), plus **Miabi Certificate import**, **Miabi Domain with a certificate**, **Miabi mount a
config** and **Miabi mount a volume**.

### Names from your workspace

After `app:`, `volume:`, `config:`, `secretRef:`, `keySecretRef:`, `registry:`, `repository:`,
`tls.certificate:`, a [Certificate](/cicd/manifest-reference#certificate)'s `acme.domain:` or
`${{ secrets.`, completion offers the names declared in this folder's manifests and the ones that exist
in the current workspace. A reference to an app, secret, volume, config, certificate or domain that
exists in neither is underlined before you apply. **Go to definition** jumps from a reference to the
manifest that declares it.

![Completion offering live app names, and a warning on a secret that does not exist](/img/vscode/references.png)

### Which files it recognises

Any YAML file that declares `apiVersion: miabi.io/v1` near the top, wherever it lives:
[GitOps](/cicd/gitops) sources can point at any directory, so there is no file name convention to
rely on. A top-level `kind: Pipeline` makes it a pipeline file, with its own schema and a **Run** lens.

Files matching `miabi.manifestGlobs` (by default `*.miabi.yaml` and `*.miabi.yml`) get the schema before
they declare an `apiVersion`. A file that declares another one, such as a Kubernetes manifest, is never
treated as Miabi's.

## Plan and deploy

### Live state and plans

A lens above each resource shows its live state, such as `live · running`, or `not in dev yet` when
applying would create it.

**Miabi: Preview plan** runs a dry-run apply (`miabi apply -f <file> --dry-run`). Each change is written
to the Miabi output (`size: 1Gi → 2Gi`), and a lens appears above every resource the plan touches, such
as `plan: resources.memory: 64Mi → 128Mi`. The lenses disappear when you edit or apply the file, so they
never describe an older version.

![Previewing a plan: the lens shows the memory change](/img/vscode/plan.gif)

### Deploy

The **Deploy** lens plans the file first. If the application is new or differs from the manifest, it
runs `miabi apply -f <file>`, and asks first when the file would change other resources too. If the
application already matches, it redeploys it as it is. Afterwards it offers the app's URL, logs and
status.

![Deploying a change from the Deploy lens](/img/vscode/deploy.gif)

Apply asks for confirmation (`miabi.confirmApply`) and delete always asks. Once started, neither can be
cancelled, because the server keeps converging. Cancelling a deploy only stops waiting for it.

### Live manifests and drift

**View live manifest** on an application exports it from the server and opens it read-only.
**Save to workspace** writes it to a file, so an app created in the console can be versioned and
applied. **Compare with live** diffs a declared application against the export, so you see drift
before you apply.

Exporting is audited by Miabi, so it only runs when you ask. Secret environment variables come back by
name with an empty value. An app owned by a [GitOps](/cicd/gitops) source is refused, because its
manifest lives in that repository.

## Resource graph

**Miabi: Show resource graph** (the **Graph** lens, or the button in the editor title) draws the file's
resources and the references between them: an application's volumes, configs, databases and secrets,
routes and the apps they serve, jobs and the apps they run. Switch to **Folder** to see every manifest
in the folder. The graph follows your edits as you type.

When you are signed in, each resource shows its live status (synced, out of sync or not created) with
what an apply would change. A reference to something no file declares is drawn dashed, and marked
**not found** when the workspace does not have it either. From a resource you can deploy an app,
compare it with live, or open it in the browser or the console.

[GitOps projects](/cicd/gitops) get the same view from the **GitOps** group in the Workspace view,
read from the project's repository at its tracked ref.

![The graph of a GitOps project: a route in front of the web app, which calls an API backed by a database](/img/vscode/gitops.png)

## The Miabi sidebar

- **Workspace**: applications (deployments, releases, environment variable names, routes), databases,
  volumes and their backups, routes, domains, certificates with their status and expiry, jobs and their
  recent runs, cronjobs, configs, secrets, stacks, GitOps projects, pipelines and registry
  repositories. Each group loads when you expand it.
- **Contexts**: every server the CLI knows. Click one to switch.
- **Manifests**: every manifest and pipeline file in the folder, with plan, apply and delete.

Resources also offer **Open in console**, **Copy name**, database logs, **Copy connection URI**, secret
**Reveal and copy** and route **Open in browser**. Revealing a secret, database credentials or a
sensitive config asks first, is [audited](/operations/audit-log), and the clipboard is cleared
after a minute.

![The Miabi sidebar and status bar](/img/vscode/sidebar.png)

The status bar shows `workspace / pinned app`. It turns amber when you are signed out or the server is
unreachable, and red for contexts matching `miabi.highlightContexts` (for example `prod*`), so you
notice when you are about to change production.

## VS Code for the Web

The extension also runs on [vscode.dev](https://vscode.dev) and [github.dev](https://github.dev). There
is no CLI in a browser, so it offers only what works from the files alone:

| | Desktop and remote | Browser only |
|---|---|---|
| Completion, validation, hovers and snippets | Yes | Yes |
| Names from this folder's manifests, go to definition | Yes | Yes |
| **Manifests** view | Yes | Yes |
| Resource graph of a file or folder | Yes | Yes, without live status |
| Names and warnings from the live workspace | Yes | No |
| Live state, plans, apply, deploy, logs | Yes | No |
| Live manifests, GitOps project graph | Yes | No |
| **Workspace** and **Contexts** views, status bar | Yes | No |

A browser connected to a remote machine, such as a GitHub Codespace, runs the full extension on that
machine, so the CLI-based features work there when the CLI is installed.

## Settings

| Setting | Default | Notes |
|---|---|---|
| `miabi.cliPath` | `miabi` | Path to the CLI. User settings only: a repository cannot change it. |
| `miabi.confirmApply` | `true` | Ask before applying. |
| `miabi.highlightContexts` | `[]` | Globs (context, workspace or server host) shown red in the status bar, e.g. `prod*`. |
| `miabi.statusBar.showContext` | `false` | Also show the context, as `workspace (context)`. |
| `miabi.checkReferences` | `true` | Warn about references to resources that exist nowhere. |
| `miabi.liveLens` | `true` | Show live state above each resource. |
| `miabi.manifestGlobs` | `**/*.miabi.yaml`, `**/*.miabi.yml` | Paths that get the schema before they declare an `apiVersion`. |

Some features need a recent CLI: the resource graph's live status needs `miabi topology`, live
manifests need `miabi apps manifest`, and the routes, domains, certificates, jobs and cronjobs groups need
their `ls` commands (`miabi certificates` came with CLI 0.28.1). With an older CLI, those parts show
an update hint.

## Related

- [Manifest reference](/cicd/manifest-reference) — every kind and field the extension completes.
- [`miabi` CLI](/cicd/cli) — the extension runs it for everything that talks to a server.
- [GitOps](/cicd/gitops) — reconcile the same manifests continuously from Git.
- [Terraform & OpenTofu](/cicd/terraform) — manage the same resources in HCL instead.
