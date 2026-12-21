---
sidebar_position: 1
title: Applications Overview
description: What an application is in Miabi, the three deployment sources, and how to create one from the web console.
---

# Applications Overview

An **application** is the deployable unit in Miabi. It is owned by a [workspace](/workspaces/overview) and represents a long-running service — a web app, an API, a worker — that Miabi builds, runs, routes, and keeps online for you. You never touch Docker commands; the console handles the full lifecycle.

![The application overview page showing deployment status and recent activity](/img/screenshots/app-overview.png)

## The three sources

An application runs from one of three sources:

| Source | What Miabi does | Best for |
|--------|-----------------|----------|
| **Git repository** | Builds an image from your repo on a [build runner](/cicd/runners), with buildpacks or a Dockerfile | Apps you build from source on GitHub, GitLab, or Bitbucket |
| **Docker image** | Pulls a prebuilt image from a registry | Off-the-shelf images, CI-built artifacts, internal registries |
| **Marketplace template** | Provisions a curated, versioned template (WordPress, Ghost, n8n, …) | One-click installs of common software |

See [Deploy from Git](/applications/deploy-from-git), [Deploy from a Docker image](/applications/deploy-from-image), and the [Marketplace](/marketplace/overview) for each path.

## Creating an application

From **Applications** (or the workspace dashboard), click **New application**, give it a name, and
choose a source. Marketplace templates are installed from the [Marketplace](/marketplace/overview)
page instead.

![The create-application dialog with the source selector](/img/screenshots/app-create.png)

1. **Name** your app — this becomes its identifier within the workspace.
2. **Pick a source** — Docker image or Git repository.
3. **Configure** the source (image, tag and registry credential, or repository, branch and build
   method), and optionally its container ports, networks and stack.
4. **Create application**.
5. **Deploy** — creating an app does not start it. Set [environment
   variables](/applications/environment-variables) and resource limits if needed, then deploy
   from the app's page.

:::tip
You can create an app with minimal configuration and refine it later. Most settings can be changed and applied on the next deploy.
:::

## The Applications list

**Applications** lists every app in the workspace, with its **Source**, **Node**, **Status**, **Last
deployed** and **Created** time.

- **Search** matches an app's name, image, repository or node.
- **Sort** by clicking a column header: Application, Node, Status, Last deployed or Created. Click it
  again to reverse the order. Sorting by status puts the apps that need attention first.
- **Group by** Stack or Status. Each group folds open or closed, and shows how many apps it holds.

The sort is kept in the address, so a sorted list can be bookmarked or shared, and the console
remembers your last sort and grouping in this browser.

### Pinning

Click the pin next to an app to keep it at the top of the list, whatever the sort. Pinned
resources also appear in a **Pinned** strip on the workspace dashboard, one click from their page.
The **Databases**, **Volumes** and **Stacks** lists have the same pin.

Pins are yours: other members of the workspace don't see them. You can pin up to 10 resources in a
workspace; unpin one to make room.

## Application tabs

Once created, each application has a set of tabs in the console:

- **Overview** — status, recent activity and live resource usage.
- **Events** — the app's [timeline](/applications/logs-and-timeline#application-timeline) of lifecycle events.
- **Logs** — live, streaming [container logs](/applications/logs-and-timeline).
- **Deployments** — each deploy with its live log, and the controls of a running [canary](/applications/canary-deployments).
- **Environment** — [environment variables and secrets](/applications/environment-variables).
- **Network** — internal hostname, [external access](/applications/exposing-your-app#method-1--one-click-external-access) and networks.
- **Routes** — the [routes](/applications/exposing-your-app#method-2--your-own-domain) that serve the app on your domains.
- **Ports** — declared container ports and [host port bindings](/applications/exposing-your-app#method-3--a-published-host-port).
- **Volumes** — attached volumes and mounted config files.
- **Databases** — linked [databases](/databases/overview) and their connection details.
- **Releases** — every release, with **Activate** to [roll back](/applications/releases-and-rollbacks).
- **Access** — Enterprise [per-resource policies](/workspaces/roles-and-permissions#per-resource-policies) for this app.
- **Settings** — source, configuration, deployment strategy, [resources](/applications/scaling-and-resources), container labels, healthcheck, GitOps manifest, and the danger zone.

## Finding your way in long lists

The Applications, Databases, Volumes, Stacks, Jobs, Secrets and Domains lists sort by name, A→Z, by
default. Click a column header to sort by it, and click it again to reverse the order; date columns
start with the newest. Miabi remembers your choice for each list in this browser, and puts it in
the page URL, so a link opens the same view for a teammate.

On the Applications list:

- **Status** sorts trouble first: failing apps, then apps deploying or starting, then stopped apps,
  then running ones.
- **Last deployed** shows when each app last deployed successfully. An app that has never deployed
  goes to the end.
- **Group by** splits the list by **Stack** or by **Status**. Click a group header to collapse it.

**Pin** an application, database, volume or stack with the pin icon next to its name (it appears
when you hover over the row). Pinned resources always lead their list, whatever the sort, and show
in a **Pinned** strip on the dashboard. You can pin up to 10 resources in a workspace. Your pins are your own: other members don't see them, and
they are removed when you leave the workspace or the resource is deleted.

From the [CLI](/docs/cicd/cli#sorting-and-pins), use `--sort` on the list commands and `miabi pin`.

## If the app disappears

Miabi watches for an application whose container — or swarm service — has gone missing from under
it, for example removed by hand on the node. What happens then is the platform's
[reconciliation](/operations/reconciliation) mode, which an app can
[override](/operations/reconciliation#per-app-override) in **Settings → Resources → If this app
disappears**. While the platform mode is `off`, no app is watched.

| Option | What it does |
|---|---|
| **Platform default** | Follows the platform-wide mode. The default. |
| **Leave this app alone** | The app is not watched, reported or touched. |
| **Report only** | The disappearance is reported (app event, alert, metrics) but never acted on — even while the platform redeploys. |
| **Redeploy in place** | The app is redeployed on the node or cluster it already ran on, even while the platform only reports. |

Whatever you choose, a missing **data volume** always stops a redeploy: Docker would hand the app a
new, empty volume, so the data has to be restored from a backup first.

## What this section covers

The rest of the Applications section walks through each capability: deploying from [Git](/applications/deploy-from-git) or an [image](/applications/deploy-from-image), **[exposing the app to the internet](/applications/exposing-your-app)**, managing [environment variables](/applications/environment-variables), [releases and rollbacks](/applications/releases-and-rollbacks), [scaling](/applications/scaling-and-resources), running [one-off jobs](/applications/jobs), grouping apps into [stacks](/applications/stacks), promoting through [environments](/applications/environments), and watching [logs and the timeline](/applications/logs-and-timeline).
