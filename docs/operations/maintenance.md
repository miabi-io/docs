---
sidebar_position: 5.5
title: Platform Maintenance
description: Put Miabi in read-only or full maintenance, now or on a schedule, pause deploys and scheduled work, warn users in advance, and hold the platform through upgrades and restores.
---

# Platform Maintenance

Maintenance takes the platform out of service for its users while you upgrade it, restore it or
work on its infrastructure. Platform admins keep full access throughout.

**Running applications are not affected.** Their containers keep serving traffic, their routes
and certificates keep working. Maintenance controls who can use the Miabi console and API; it never
stops a workload. To park one public site behind a maintenance page, use
[route maintenance](/networking/routing-and-middlewares#maintenance-mode) instead.

Open **Admin → Platform → Maintenance**.

![The Maintenance page: status, pre-flight checks, the scheduled window and the history](/img/screenshots/admin-maintenance.png)

## Levels

| Level | Users | Platform admins |
|---|---|---|
| **Read-only** | Can sign in and look around. Every change is refused: no deploys, no edits, no new resources. The console hides the buttons that would fail and shows a banner. | Full access |
| **Full** | See a maintenance screen instead of the console. The API answers `503` to everything except sign-in. | Full access |

Who keeps access during either level:

- **Platform admins**, signed in to the console, or calling the API with an account-wide API key
  that has the `admin` scope. A workspace-scoped key, or a key without `admin`, is treated like any
  user.
- **Addresses you allow** for the window, as IP addresses or CIDR ranges, for example a status
  checker or a team VPN.
- **Sign-in, health checks and metrics** (`/api/v1/auth`, `/healthz`, `/readyz`, `/metrics`), so
  admins can still sign in and monitoring keeps working.
- **Machine-to-machine traffic**: node agents, runners, the gateway, the Billing API and
  workspace migration, so the platform's own parts keep talking to each other.
- **Signed Git push webhooks** for pipelines and GitOps sources. With work paused they are accepted
  but held, see [below](#pausing-work).

## Starting maintenance

Choose **Start maintenance**, pick the level and, optionally:

- **Message for users** (up to 500 characters). Leave it empty and users see a standard message in
  their own language.
- **Internal reason**, kept in the history and the audit log, and never shown to users.
- **Expected end**. Maintenance ends by itself at that time; until then users see when to expect
  the platform back. Leave it empty to end it yourself.
- **Pause work**, see [below](#pausing-work).
- **Also allow these addresses**.

The form previews exactly what users will see. Maintenance starts as soon as you confirm; every
Miabi process picks it up within a couple of seconds.

The status card shows the active window: its level, since when, the expected end, whether work is
paused and who started it. **Edit or extend** changes any of these while it runs, for example to
push the expected end back. **End maintenance** gives the platform back to users at once.

## Scheduling

:::info Enterprise
Scheduling needs an Enterprise license. Every edition can start maintenance now, set when it ends
and pause work.
:::

Choose **Schedule** to plan maintenance ahead. On top of the fields above, set the **start time**
and the **advance notice**:

- From the notice time, every signed-in user sees a banner naming when maintenance starts, its
  level and, if set, when it ends.
- With an Enterprise licence, a pinned [announcement](/administration/announcements) goes out
  to everyone at the same time and is withdrawn when maintenance ends.

The scheduled window starts and ends on its own. You can edit or cancel it until it starts.

If the licence lapses, windows that are already scheduled still start and end on time and can
be cancelled, but new ones cannot be scheduled and existing ones cannot be edited.

Only one window can cover a given time: a window that overlaps an active or scheduled one is
refused.

## Pausing work

**Pause work** holds everything that changes workloads or data until maintenance ends:

- **Deploys, pipeline runs, database provisioning and upgrades, jobs and canary steps** wait in
  their queues and run afterwards in order. Nothing is lost or failed.
- **Scheduled tasks**, such as database and volume backups, platform backups, GitOps syncs,
  registry cleanup, scheduled pipelines and CronJobs, skip their runs. **Admin → Jobs**
  marks them *Paused* and shows when one was skipped. They run again at their next scheduled time
  after maintenance ends.
- **Git pushes** to a pipeline still create the run, which waits in the paused queue. A push to a
  GitOps source is recorded, and the source syncs once when maintenance ends.

Notifications, alert deliveries and workspace exports keep running.

Turn on **Pause work** for anything that rewrites the platform's data, such as an upgrade or a
restore. Leave it off for short, read-only work where queued deploys may as well run.

## Before you start

The **Pre-flight** panel shows what is happening right now, so you can choose a quiet moment:

- deployments, pipeline runs, backups, platform backups, workspace exports and location
  migrations still in progress
- the remote nodes and runners online
- each background queue: what is waiting, what is running, and whether paused work holds it
- the age of the last platform backup, with **Back up now**

Starting maintenance does not cancel work that is already running; with work paused, nothing new
starts. Wait for the counters to reach zero before a disruptive step.

## Upgrading in maintenance

`miabi system upgrade --maintenance` holds the platform in full maintenance, with work paused, while
the control plane is replaced:

```bash
sudo miabi system upgrade --maintenance
sudo miabi system upgrade --version %MIABI_VERSION% --maintenance --maintenance-level read_only
```

The window opens in the running control plane before the rollout and closes in the new one once it
is healthy. If the rollout fails, maintenance stays on: check the platform, then end it from the
Maintenance page or with `sudo miabi system maintenance end`. The control plane in use must be
recent enough to have the maintenance command; an older one prints a warning and the upgrade goes
ahead without maintenance.

See [Upgrading](/upgrades/upgrading).

## Restoring in maintenance

A [platform restore](/administration/platform-backup) from **Admin → Platform Backup**
overwrites live data, so it runs only during **full** maintenance with **work paused**: users can
not write over what is being restored, and no deploy or backup runs halfway through it. When none
is active, the restore dialog offers to start one. End it yourself once you have checked the
result.

Restoring the control-plane database also replaces the maintenance history with the one in the
backup, so the platform reopens when that restore completes. Start a new window if you need more
time.

## From the host

On the Miabi host, `miabi system maintenance` does the same without signing in, through the
control-plane container. It works even when the console is unreachable:

```bash
sudo miabi system maintenance status
sudo miabi system maintenance start --pause-work --ends-in 30m --message "Back by 14:30 UTC"
sudo miabi system maintenance schedule --at 2026-12-20T02:00:00Z --ends-in 1h --notice 24h --level read_only
sudo miabi system maintenance cancel 12
sudo miabi system maintenance end
```

`--at` takes an RFC 3339 time or a delay such as `2h`; `schedule` needs the Enterprise
entitlement described in [Scheduling](#scheduling). `cancel` takes the id `status` shows for a
scheduled window.

## Pinning from the environment

`MIABI_MAINTENANCE_MODE=read_only` or `full` holds the platform in maintenance from the moment it
starts, whatever the console says, and locks the Maintenance page. Remove it, or set it to `off`,
and restart Miabi to open the platform again.

```bash
sudo miabi system env set MIABI_MAINTENANCE_MODE=full --apply
sudo miabi system env unset MIABI_MAINTENANCE_MODE --apply
```

Use it when the platform must stay closed across restarts, for example during a migration to new
hardware.

## For API clients

A request refused by maintenance gets **HTTP 503** with the standard error envelope:

```json
{
  "success": false,
  "data": null,
  "error": {
    "status_code": 503,
    "code": "PLATFORM_MAINTENANCE",
    "message": "Back by 14:30 UTC",
    "error": "full"
  }
}
```

- `code` is always `PLATFORM_MAINTENANCE`; `error` is the level, `read_only` or `full`.
- `Retry-After` is the number of seconds until the expected end, or `300` when there is none.
- `X-Miabi-Maintenance` repeats the level.

The `miabi` CLI turns this into a plain message naming the level. `GET /api/v1/info` needs no
sign-in and carries a `maintenance` object while maintenance is active, or once a scheduled
window's advance notice has begun:

```json
"maintenance": {
  "level": "full",
  "status": "upcoming",
  "message": "",
  "starts_at": "2026-12-20T02:00:00Z",
  "ends_at": "2026-12-20T03:00:00Z"
}
```

Platform admins manage windows through `/api/v1/admin/maintenance` (`GET` the state, `POST` to start
or schedule, `PATCH /{id}` to edit, `POST /{id}/end` to end or cancel, `GET /history`,
`GET /preflight`). See the API reference served at `/docs` on your install.

## Monitoring and audit

With [metrics](/operations/monitoring) enabled, Prometheus gets:

| Metric | Meaning |
|---|---|
| `miabi_maintenance_active{level="read_only"}` | `1` while a read-only window is active |
| `miabi_maintenance_active{level="full"}` | `1` while a full window is active |
| `miabi_maintenance_paused_work` | `1` while the active window pauses work |

Starting, scheduling, editing, ending and cancelling a window are recorded in the
[audit log](/operations/audit-log) as `platform.maintenance.*`, and so are the automatic start
and end of a scheduled window. Platform admins also get an inbox notification when maintenance
starts and ends. The **History** card lists every window that ended, with its duration and who
started and ended it.

## Upgrading from the maintenance setting

Before this page existed, maintenance was the **Maintenance mode** switch in Platform Settings,
which behaved like **full** maintenance. Upgrading removes the switch. If it was on, the platform
stays in full maintenance after the upgrade, as an open-ended window you end from the Maintenance
page.
