---
sidebar_position: 2
title: Deploy from Git
description: Connect a GitHub, GitLab, or Bitbucket repository and let Miabi clone, build, and deploy your application.
---

# Deploy from Git

Deploying from Git is the most common way to run an application in Miabi. You connect a repository, pick a branch, and Miabi builds an image from the code on a [build runner](/cicd/runners) — automatically detecting how to build it.

![The deploy-from-Git configuration screen](/img/screenshots/deploy-from-git.png)

## Connecting a repository

When creating an application, choose **Git repository** as the source. Any Git host reachable over
HTTPS works — GitHub, GitLab, and Bitbucket are simply the common cases; there is no provider to
select.

1. **Repository** — pick a saved repository, or **Enter a repository URL**.
2. **Repository URL** — the clone URL, when no saved repository is picked. Miabi adds it to
   **Sources → Git Repositories** and attaches the app to it; if the URL is already saved, the app
   uses that repository instead.
3. **Branch / ref** — the branch to deploy (for example `main` or `production`).
4. **Build method** — see [How builds work](#how-builds-work).
5. **Source path** — the folder to build from, for a monorepo. Leave it empty for the repository
   root.

The repository record owns the URL and its credentials: changing the URL there moves every app that
uses it, and a repository's page lists the apps, pipelines and GitOps projects using it.

### Monorepos

Point **Source path** at the service's folder. The Dockerfile is looked up there (or at the path
set under **Dockerfile options**, relative to the source path), and the folder is the build
context. In a manifest:

```yaml
kind: Application
metadata: { name: api }
spec:
  source:
    git: https://github.com/miabi-io/examples.git
    path: go
  ports: [{ container: 8080 }]
```

From the CLI:

```bash
miabi apps create api --git-repo https://github.com/miabi-io/examples.git --path go
```

## Git credentials

For private repositories, Miabi needs access. Add an access **token** to the repository under
**Sources → Git Repositories**; a repository Miabi created from a URL you entered is marked
*Auto-created* and starts without one. When its connection check fails, the app page shows a banner
with an **Add credentials** link. The credential is stored per workspace, encrypted at rest, and
reused by every application on that repository. To keep it in Git too, declare it as a
[`GitRepository`](/cicd/manifest-reference#gitrepository) manifest that references the token
in the vault.

:::warning SSH keys do not work for app builds
A saved repository can use the `ssh` auth type, but builds run on a runner, which clones over HTTPS
with the token embedded — a deploy of an app whose repository uses an SSH key fails. Use a
token (a read-only deploy token or fine-grained access token) instead.
:::

:::caution
Use scoped, read-only deploy keys or tokens where possible. Credentials are never logged and are stored encrypted — see [Encryption](/security/encryption).
:::

## Git servers on a private network

Since version 1.10.41, Miabi refuses to connect to a Git server on a private address, so that
workspace members can't use a repository URL to probe your internal network. This applies to app
sources, pipelines and [GitOps](/cicd/gitops), including repositories you had already saved. It also
applies to a hostname that resolves to a private address. The error is:

> the repository host is a private or internal network address

If you run Gitea, GitLab or another Git server on your LAN, a platform operator can allow private
addresses for the whole instance:

```bash
sudo miabi system env set MIABI_GIT_ALLOW_PRIVATE_TARGETS=true
sudo miabi system apply
```

If the CLI says it doesn't know this variable, update the CLI first. On a Docker Compose install, set
the variable in `.env` and recreate the containers.

To allow it while upgrading from an earlier version, so that no sync or deploy fails in between:

```bash
sudo miabi system upgrade \
  --env MIABI_GIT_ALLOW_PRIVATE_TARGETS=true \
  --allow-env MIABI_GIT_ALLOW_PRIVATE_TARGETS
```

`--allow-env` lets a CLI that is older than the setting accept it.

Loopback and link-local addresses, including the cloud metadata service, stay blocked either way, and
`file://` URLs are not supported. The [runner](/cicd/runners) clones the repository itself, so it must
be able to reach the Git server too.

## How builds work

The app's **Build method** decides how the image is built:

- **Auto** (the default) — builds the repository's `Dockerfile` when there is one, otherwise uses buildpacks.
- **Dockerfile** — always builds the `Dockerfile`. This gives you full control over the runtime.
- **Buildpacks** — Cloud Native Buildpacks detect the language and produce a runnable image without you writing any Docker configuration. An optional **Builder image** overrides the platform's default builder.

### Dockerfile options

Under **Dockerfile options** (and the `build.dockerfile` block of a
[manifest](/cicd/manifest-reference#building-from-source)):

- **Dockerfile** — the file to build, relative to the source path. Default `Dockerfile`.
- **Target stage** — builds one stage of a multi-stage Dockerfile.
- **Build args** — passed as `--build-arg`. A value containing `${{ secrets.NAME }}` is resolved
  from the vault at build time and passed as a build secret instead, so it never lands in an image
  layer. Read it with `RUN --mount=type=secret,id=NAME`; see
  [build secrets](/cicd/manifest-reference#build-secrets).

These options, and a source path on a buildpack build, need a runner on version 0.5.0 or later.

Every build runs on a registered [runner](/cicd/runners), which pushes the image to the registry;
the node only pulls it. There is no fallback to building on the node: with no runner available, the
deploy waits and then fails. The result is an immutable image that becomes a new
[release](/applications/releases-and-rollbacks).

### Build cache

Builds reuse cached layers, shared by direct deploys and pipeline runs of the app. When a cached
layer has gone stale, **Settings → Source → Build cache → Invalidate** makes the next build rebuild
every layer (nothing is deleted), or tick **Rebuild without cache** when deploying to skip the cache
once. From the CLI: `miabi apps invalidate-cache web`.

## Build limits

Builds run under a **platform-wide** time limit so a runaway build can't occupy a runner forever:

| Limit | Where it is set | Default |
|-------|-----------------|---------|
| **Build time** | `MIABI_BUILD_TIMEOUT_MINUTES` (operator env) | 30 minutes |

These are platform settings, not per-application ones — an app has no build-memory or build-time
field. The `CPU` and `Memory` limits on an application cap its **running container**, not its build.

## Re-syncing the repository pipeline

If your repository carries a `pipelines.yaml`, Miabi adopts it when the app is created and deploys
run through it. Two cases leave the app out of step with the file, and **Settings → Source →
Re-sync** fixes both:

- **You added the file after creating the app** (or the app only just became a Git app). Re-sync
  adopts it, and deploys start running through the pipeline.
- **You edited the file.** Miabi re-reads it on each run, so this is only needed to pick the change
  up *now* — for instance to confirm the document still parses before your next deploy.

Re-sync reports what it did: adopted, updated, or already up to date. A repository with no pipeline
file is not an error — the app simply keeps building directly.

From the CLI:

```bash
miabi apps resync-pipeline web
```

## Moving it into GitOps

An app you built here can be described as a manifest and committed alongside your code: **Settings →
GitOps manifest → Generate manifest**. The generated document carries the repository, ref and build settings
under `source`, so applying it elsewhere rebuilds from the same code rather than pulling the image
this install happened to produce. See the
[manifest reference](/cicd/manifest-reference#building-from-source).

## Switching to a prebuilt image

A Git app can switch to pulling a prebuilt image without being recreated — see
[Switching between image and Git](/applications/deploy-from-image#switching-between-image-and-git).
Note that switching away from Git removes any pipeline adopted from the repository.

## Redeploying

Trigger a new build manually from the **Deployments** tab at any time. An application has no
build-on-push setting of its own: to build and ship a release on every push, or for anything beyond
these build options (tests before the build, several images, approvals), write a
[pipeline](/cicd/pipelines) with a push trigger. See [Deploy on push](/cicd/git-push-deploy).

:::tip
Every Git deploy produces a tracked release. If a build ships a regression, roll back instantly from the [Releases](/applications/releases-and-rollbacks) tab.
:::
