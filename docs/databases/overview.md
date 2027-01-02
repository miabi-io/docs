---
sidebar_position: 1
title: Databases Overview
description: Managed PostgreSQL, MySQL, MariaDB, Redis, MongoDB, and libSQL owned by your workspace.
---

# Databases Overview

Miabi can provision and run **managed databases** as Docker containers, owned by a
workspace and ready for your apps to consume — no manual container wrangling required.

![Databases](/img/screenshots/databases.png)

## Supported engines

| Engine | Typical use |
|--------|-------------|
| **PostgreSQL** | General-purpose relational database. |
| **MySQL** | Relational database, broad app compatibility. |
| **MariaDB** | MySQL-compatible relational database. |
| **Redis** | In-memory cache, queues, sessions. |
| **MongoDB** | Document database. |
| **libSQL** | SQLite-compatible edge/embedded database (Turso `sqld`), accessed over HTTP. |

:::note
**libSQL** behaves a little differently from the other engines: an instance hosts a
**single** database (you can't create additional logical databases on it), clients speak
**HTTP/Hrana** rather than a wire protocol (so there's no `psql`-style shell), and it
authenticates with a **JWT auth token** instead of a username/password. See
[Access & Credentials](/databases/access-and-credentials#libsql-token-auth).
:::

## What "managed" means

When you provision a database, Miabi:

- Runs the engine in a container scoped to your workspace.
- Generates and stores **managed credentials**, encrypted at rest.
- Connects it to the workspace's internal network so apps can reach it — **without**
  exposing any port on the host.
- Tracks its engine, version, and resource sizing so you can upgrade or scale later.

You don't get root over the host's Docker; you get a database that Miabi keeps wired up
to the rest of your workspace.

## Lifecycle

1. **Provision** — pick an engine, version, and size. See
   [Provisioning](/databases/provisioning).
2. **Connect** — apps consume the [credentials](/databases/access-and-credentials)
   over the internal network.
3. **Operate** — monitor, back up, and upgrade over time.
4. **Decommission** — delete when no longer needed (take a backup first).

## The database page

Open a database from **Databases** to manage the instance. Its tabs:

- **Overview** — details, live resource usage, and any external forwards that are open.
- **Databases** — the logical databases on the instance, their users and the apps linked to them,
  with each one's connection details. See [Access & Credentials](/databases/access-and-credentials).
- **Backups** — manual backups and backup schedules, per logical database. See
  [Backups](/storage/backups).
- **Recovery points** — instance-wide recovery points to restore from.
- **Events** — the instance's timeline of lifecycle events, such as upgrades.
- **Logs** — the database container's logs, live.
- **Network** — the networks it is on, and its in-network address for apps.
- **Settings** — engine [version upgrade](/databases/version-upgrades), [resources](/databases/provisioning#changing-resources),
  networks, sharing, redeploy the container, and the danger zone.

A **Redis** instance has no logical databases and no backups yet, so it shows no **Databases**,
**Backups** or **Recovery points** tab.

## Sharing an instance

Several databases can live on one instance, sharing its CPU, memory, restarts and upgrades. Workspace
admins choose which ones under **Settings → Sharing**:

| Sharing | What can be placed on the instance |
|---|---|
| **Open** | Any database, including those placed automatically for apps and templates. |
| **Named only** | Only databases that pick this instance: created on its page, chosen in a template install, or [named in a manifest](/cicd/manifest-reference#targeting-a-named-instance). |
| **Exclusive** | A single database, for a single app. |

An instance provisioned for one app or template as a dedicated instance starts as **Named only**.
Changing the setting never removes databases that are already there. Redis and libSQL instances have
no sharing setting, since they host no separate databases.

## Where related features live

- **Access from your machine** — databases aren't exposed to the host by default; use
  [port forwarding](/networking/port-forwarding) for temporary external access.
- **Backups** — manual and scheduled backups, and instance-wide recovery points, are covered in
  [Backups](/storage/backups).
- **Upgrades** — engine [version upgrades](/databases/version-upgrades), with an automatic
  safety backup and rollback.
- **Lost data volumes** — if a database's data volume disappears, Miabi raises an alert and refuses
  to start the database on an empty one. See
  [Volumes](/storage/volumes#when-a-volumes-data-goes-missing).

:::note
Redis backups are **not yet supported**. Treat Redis as a cache/queue you can rebuild,
not as your source of truth, until backup support lands.
:::
