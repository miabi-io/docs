---
sidebar_position: 3
title: Alerts & Notifications
description: A dashboard bell and inbox that surface what actually matters — crash-loops, failed deploys, expiring certs, offline nodes — deduplicated and auto-resolving.
---

# Alerts & Notifications

The **bell** in the top bar and the **Notifications** page show you the things
that actually matter about your workspaces — *"your app is crash-looping"*,
*"the deploy failed"*, *"this volume is 92% full"*, *"a node went offline"* — as a
short, actionable list, not a firehose of raw events.

The difference is judgement. A crash-looping app emits ~40 Docker events in two
minutes; a naive feed shows 40 red rows. Miabi shows **one** alert that updates
in place (*"crash-looping — 8 restarts"*) and **auto-resolves** to *"recovered"*
when it stabilizes.

![From signals to notifications](/img/alerts-lifecycle.svg)

Three layers make that work:

- **Signals** — raw, factual facts from the platform (container events, deploy
  and backup outcomes, cert/disk/quota scans, node/runner status).
- **Alerts** — the derived, deduplicated, stateful conditions. Workspace-level
  and shared.
- **Notifications** — the per-user delivery. Read/unread is per user.

![The Notifications inbox with unread notifications, alerts and platform announcements](/img/screenshots/alerts.png)

## What you get — the built-in catalog

Alerts arrive already tuned so a normal deploy is silent and a real problem is
one line. Each links to the resource and, where possible, an action.

| Alert | Severity | Fires on | Auto-resolves when |
|---|---|---|---|
| Deploy failed | critical | a build/deploy fails | the next deploy succeeds |
| App crash-looping | critical | repeated container exits in a window | it stays healthy / a good deploy |
| App OOM-killed | critical | a container is OOM-killed | it recovers |
| App unhealthy | warning | the health check fails | it reports healthy |
| Workload missing | warning | an app's container or swarm service disappeared from its node or cluster | it exists again |
| Stopped outside Miabi | warning | an app's container was stopped with `docker stop` or the node's Docker page | it runs again |
| Down, network unreachable | critical | an app's or database's container went down and Docker could not reconnect it to its network | it runs again |
| Cannot be brought back | critical | the control manager gave up bringing back an app or a database container | the workload is running again |
| Data volume lost | critical | the volume holding an app's or database's data is gone, or was recreated outside Miabi | the volume exists again |
| Volume near full | warning → critical | usage ≥ 85% / ≥ 95% | usage drops back |
| Database crash-looping | critical | repeated database container exits in a window | it reports healthy / it starts |
| Database OOM-killed | critical | a database container is OOM-killed | it reports healthy / it starts |
| Database unhealthy | warning | the database health check fails | it reports healthy |
| Database provisioning failed | critical | an instance does not finish provisioning | it is provisioned |
| Database upgrade failed | critical | a version upgrade does not complete | an upgrade succeeds |
| Database backup failed | critical | a backup run fails | the next backup succeeds |
| Recovery point failed | critical | a whole-instance recovery point does not complete, or fails verification | the next recovery point succeeds |
| TLS certificate expiring | warning → critical | &lt; 14 days / &lt; 3 days to expiry | it is renewed |
| Certificate issuance failed | critical | ACME issuance/renewal fails | it is issued |
| Approaching quota | warning | a resource passes 90% of the plan limit | usage drops back |
| Node offline | critical | an agent tunnel drops | the node reconnects |
| Tenant isolation not applied | warning | [isolation](/security/tenant-isolation) is on for a node but not in effect for about 15 minutes | it takes effect, or is turned off |
| Runner offline | warning | a runner tunnel drops | the runner reconnects |

Deleting an application closes every alert still open about it. Its inbox items read **Closed** and are
not marked unread again, since the delete was yours.

The workload-missing, stopped-outside-Miabi, network-unreachable, cannot-be-brought-back and
data-volume-lost alerts come from [Reconciliation](/operations/reconciliation); they fire unless the control manager is off (or the
app is set to **Leave this app alone**).

:::tip Dedup and auto-resolve are the feature
A repeat signal **folds** into the existing alert (its count climbs) instead of
creating a new one, and it never re-notifies. When the condition clears, the
alert **auto-resolves** and its notification updates to "recovered" — so the bell
never floods and never lies.
:::

## Severity & lifecycle

- **Severities:** *info* (FYI), *warning* (degraded), *critical* (down/failing).
- **Lifecycle:** an alert is `firing` → optionally `acknowledged` (you're on it,
  silence re-notification without hiding it) → `resolved` (auto when the
  condition clears, or manually). Resolved alerts are kept as history.
- **Acknowledging and resolving by hand** is available through the API
  (`POST /api/v1/workspaces/{workspace}/alerts/{alertID}/ack` and `…/resolve`);
  the console has no alerts view yet; it shows alerts through the bell and the inbox.

## Who gets what

Notifications are **workspace- and role-scoped** — you only ever see alerts for a
workspace you belong to:

- **Developers** get their apps' and databases' deploy/runtime/backup/TLS/disk and reconciliation alerts.
- **Admins/Owners** additionally get quota alerts.
- **Platform alerts** — a **node** going offline, [tenant isolation](/security/tenant-isolation) not
  taking effect on one, or a **shared runner** dropping —
  aren't tied to any tenant workspace. They are attributed to the built-in
  **Miabi System** workspace and delivered to **platform super-admins**. A
  *workspace-owned* runner, by contrast, notifies that workspace's members.

## Scheduled backups report both outcomes

A backup you start yourself reports itself: you are looking at the row. A backup at 03:00 has nobody
watching, which is the only reason its outcome has to go anywhere — so **scheduled** runs post to the
workspace inbox either way, and manual ones stay silent.

| Outcome | What appears | Severity |
|---|---|---|
| Completed | "Recovery point completed — *instance*", with the databases covered and the size stored | info |
| Failed | "Recovery point failed — *instance*", with the reason | warning, **plus** a critical alert |

A failure produces both because the two do different jobs. The alert is the open condition — it
dedups, and it auto-resolves when the next run succeeds. The inbox item is the record of that
particular run, which stays put after the condition clears.

A recovery point posts **one** item covering every database it took, not one per database. The
per-database backups inside it stay silent for that reason.

:::caution A nightly schedule per database is a nightly notice per database
Completion notices are not rate-limited. Thirty databases on their own nightly schedules produce
thirty inbox items every morning, and an inbox nobody reads is worse than no inbox — the failure
gets skimmed past with the rest. Prefer one **recovery point** schedule per instance, which collapses
the whole instance into a single notice.
:::

## Delivery

- **In-app is always on and real-time.** New notifications push to the bell over
  **SSE** — the same mechanism as live deploy logs — so the unread badge updates
  without a refresh. The **Notifications** page is the full inbox, filterable by
  workspace and **Unread only**, with mark-read / mark-all-read.
- No configuration is required; the engine runs with the platform and keeps its
  hot state (dedup windows, cooldowns) in Redis so it is correct across replicas.

:::note
This is separate from [webhooks & notification channels](/cicd/webhooks-and-notifications)
(Telegram/Slack/Discord) that fire on application *events*, and from the
[Audit Log](/operations/audit-log) (a compliance record of user actions).
Routing alerts to email/chat channels and escalation policies are on the
roadmap.
:::
