---
sidebar_position: 8
title: Telemetry
description: The anonymous installation statistics Miabi shares with its maintainers, what they include, and how to turn them off.
---

# Telemetry

Miabi sends one small, **anonymous** event when it starts and once a day. It lets the project count
how many installations exist, how many are active, which versions they run and on what platform.
Once a day it also reports how often each public marketplace template is installed, which feeds the
install counts on [the marketplace](/marketplace/overview#install-counts-and-verified-publishers).
Nothing else.

Miabi works exactly the same with telemetry off: no feature depends on it, and an air-gapped or
firewalled install simply never sends anything.

## What is shared

Each event contains only:

- **An anonymous installation identifier.** It is derived from your Install ID with a one-way hash,
  so the same installation is counted once without the Install ID itself ever leaving your server.
- **The Miabi version** you are running.
- **The edition**: Community or Enterprise.
- **The platform**: plain Docker or Docker Swarm.
- **The operating system and CPU architecture**, for example Linux on amd64.

### Template usage

The daily event comes with a second report, sent under the same identifier and the same opt-out
to the official marketplace (`marketplace.miabi.io`), never to a catalog you configured yourself:
for each marketplace template installed on this server, its **name**, how many installs of it
**exist now**, and how many were **ever made**. Only templates from the official and community
catalogs are counted; templates from your own catalog, an imported file or a workspace source are
never named. A server with no public templates installed sends nothing.

The marketplace publishes a template's numbers only once at least three installations report it,
each on at least two different days, and caps what any one installation can add, so no count can be
traced back to one server. It does not store the address a report comes from.

**Never shared:** your Install ID, hostnames, domains, IP addresses, email addresses, users,
workspaces, application or install names, databases, resource counts or licence details. The maintainers do not
store the IP address the event comes from.

## When it is sent

- **At startup**, 1–5 minutes after boot, at most once per version per hour (a crash-looping or
  multi-replica control plane does not send repeatedly).
- **Daily** at 04:51, so a server that runs for months without a restart still counts as active.
  The template report goes out at the same time.

Development builds never send. Failures are silent and never retried; the next scheduled event
covers them.

## Turning it off

Telemetry is configured from the environment only.

| Variable | Effect |
|---|---|
| `MIABI_TELEMETRY=false` | Turns telemetry off |
| `DO_NOT_TRACK=1` | Turns telemetry off (the cross-tool convention) |

On a stack installed with get.miabi.io, add `MIABI_TELEMETRY: "false"` under `env:` in the manifest
and re-apply it. With Docker Compose, set `MIABI_TELEMETRY=false` in `.env`.

The change applies on the next restart.

## Retention

The project keeps one record per installation (the information above, plus when it was first and last seen) and deletes it
after 24 months without an event.
