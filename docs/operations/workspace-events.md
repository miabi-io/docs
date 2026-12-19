---
sidebar_position: 3.5
title: Workspace Events
description: One feed of what happened to every application and database in a workspace, filterable by severity.
---

# Workspace Events

**Workspace → Events** lists what happened to every application and database in the current
workspace, newest first: deploys, releases and rollbacks, container starts, stops and crashes,
health changes, configuration changes, database lifecycle and backups. It is the workspace-wide
view of each app's [timeline](/docs/applications/logs-and-timeline#application-timeline).

- **Filter by severity:** **All**, **Info**, **Warning** or **Errors**, to find what failed without
  reading every deploy.
- **Order:** most recent or oldest first.
- **Open the resource:** click a row to go to the application or database it is about.

Any workspace member, viewers included, can read it.

## Which view to use

| You want to know | Look at |
|---|---|
| What happened to one app | Its **Events** tab, the [timeline](/docs/applications/logs-and-timeline#application-timeline) |
| What happened across the workspace | **Workspace → Events** (this page) |
| What needs attention now | The [alerts](/docs/operations/alerts) in the bell and the Notifications inbox |
| Who changed what | The [audit log](/docs/operations/audit-log) |

Events record what happened; alerts are built from them, deduplicated, and close themselves when
the condition clears. An error event that has already recovered shows here but no longer in the bell.
