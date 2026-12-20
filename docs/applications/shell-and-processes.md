---
sidebar_position: 11
title: Shell & Processes
description: Open an interactive shell in a running container, or list its processes, from the application page.
---

# Shell & Processes

The application page has two ways to look inside a running container: **Processes** lists what
is running, and **Shell** opens an interactive terminal in it.

## Processes

**Processes** shows the container's process list (`ps aux`), read from the host, so it works for
images that ship without `ps` or without a shell. Every workspace role can open it, from
**Viewer** up.

## Shell

**Shell** opens a terminal in the container, in the browser. It runs `/bin/sh` with a TTY, as the
container's own user, so the image needs a shell: a distroless or `scratch` image has none, and the
shell fails to start.

![The Shell window on an application, with a shell open in its container](/img/screenshots/app-shell.png)

Who sees the button:

| Condition | Why |
|---|---|
| You are a workspace **Admin** or **Owner** | A shell can read every secret the app has, so it is an Admin action. |
| The workspace's plan allows shell access | Set per plan; see [Plan setting](#plan-setting) below. |

When either is missing, the button is **not shown** at all, rather than shown disabled. If you
expect a **Shell** button and there is none, check your role, then ask a platform admin whether
your plan includes shell access.

When the app is stopped the button is there but disabled: start the app to open a shell.

### Plan setting

Shell access is a plan capability: **Admin → Plans → Allow shell access into containers**
(`allow_shell_exec`). The built-in **Pro** and **Unlimited** plans allow it, and the box starts
ticked on a plan created in the console; a plan created through the API without the field does
not allow it. Changing the plan takes effect on the next shell you open; a session
that is already open stays open.

### What gets recorded

Opening a shell writes an `app.exec` [audit event](/operations/audit-log) with who opened it and on
which app. The keystrokes and output of the session are not recorded.

## Apps on remote nodes, without SSH

The shell works the same way for an app on a remote node as for one on the control-plane host:
open the app, click **Shell**, and you are in the container. You need no SSH access to the node, no
open inbound port on it, and no `docker` login on the machine.

Miabi runs the shell through the node's Docker API, over the connection it already has to that
node:

- **A node with the [agent](/nodes/agent).** The agent keeps an outbound tunnel to the control
  plane, and the shell runs through it, so it works for a node behind NAT or a firewall. The agent
  gives Miabi the node's Docker API only, never a shell on the host itself.
- **A node reached directly through its Docker API.** The shell goes over that connection.

The **Processes** list reaches remote containers the same way.

Two limits:

- **A Swarm node Miabi does not manage.** Docker has no way to exec into a task from the manager,
  so an app scheduled there shows no shell and no process list. Install the agent on that node to
  get both; see [Cluster mode](/nodes/cluster-mode).
- **A replicated app** opens its shell in **one** of its running containers; you cannot pick which
  replica.

## From the API

The shell is a WebSocket at `GET /api/v1/workspaces/{workspace}/apps/{appID}/exec`, with the same
role and plan checks. Pass `?shell=bash` to get `/bin/bash` instead; `/bin/sh` and `/bin/bash` are
the only shells accepted. A plan without shell access answers `403` before the WebSocket opens.

:::tip
A shell is for looking around. Changes made in it are lost on the next deploy or restart, because
the container is recreated from the image. Put lasting changes in the image, the
[environment](/applications/environment-variables) or a volume.
:::
