---
sidebar_position: 8
title: Stacks
description: Group related applications compose-style within a workspace, import them from a Docker Compose file, and manage them as one unit.
---

# Stacks

A **stack** groups related applications that make up a single system — a web frontend, an API, a worker, a cache — so you can manage them together, compose-style, within a [workspace](/workspaces/overview).

![A stack grouping several related applications](/img/screenshots/stacks.png)

## What a stack is

Many real systems are more than one process. A typical app might be a web service plus a background worker, talking to a database and a cache. A stack lets you treat those related applications as one logical group instead of a loose collection of separate apps. It's the Miabi equivalent of a Compose file: the pieces are defined together and belong together.

Each application in a stack is still a full Miabi application — it has its own [releases](/applications/releases-and-rollbacks), [environment](/applications/environment-variables), [scaling](/applications/scaling-and-resources), and [logs](/applications/logs-and-timeline). The stack is the grouping that ties them together.

## Names

A stack has two names, and only one of them can change:

- **Name** — the permanent handle, a lowercase slug unique within the workspace. It is the stack's
  identity: the Docker Compose project name stamped onto every member container's labels, the
  per-stack Docker network, and the key a [GitOps](/cicd/gitops) bundle matches the stack by
  are all derived from it when the stack is created. **It cannot be changed** — renaming would
  detach the stack from its own resources and make an apply create a duplicate. To use a different
  name, create a new stack and move the apps across.
- **Display name** — the free-text label shown in the console. Change it whenever you like.

## Importing a Docker Compose file

Already have a `docker-compose.yml`? Turn it into a stack instead of recreating each service by hand.
On **Stacks**, choose **Import Compose**, give the stack a name, pick a location, and paste the file. If the file uses
`${VAR}` references or `env_file: .env`, paste your `.env` in the **.env** box below it.

```yaml title="docker-compose.yml"
services:
  web:
    image: miabi/guestbook:3.4.0
    ports:
      - "8080"
      - "9090"
    environment:
      REDIS_URL: redis://cache:6379
      ADMIN_TOKEN: change-me
      METRICS_ENABLED: "true"
  cache:
    image: redis:8-alpine
    command: redis-server --appendonly yes
    volumes:
      - cache-data:/data
volumes:
  cache-data:
```

Miabi creates one application per service, inside the new stack:

| Compose | Becomes |
|---|---|
| `image` | The app's image and tag. A service with only `build:` is skipped: build it, push the image, or [deploy it from Git](/applications/deploy-from-git). |
| `ports` | Declared container ports. A published host port (`"8443:443"`) becomes a [host-port request](/security/security-center#host-ports) an admin approves, unless the workspace is privileged. One already in use is still filed, and the import names what holds it. A range (`"8000-8001:9000-9001"`) becomes one port each. |
| `environment` | The app's environment variables, in map or list form. They are imported as plain variables: mark passwords and tokens as secrets afterwards. |
| `env_file` | `.env` is loaded from the **.env** box into the services that declare it, as plain variables. A service's own `environment` wins. Any other env file is skipped. |
| `command` | The app's command, in string or list form. |
| `entrypoint` | The app's entrypoint, in string or list form. An empty value (`""` or `[]`) clears the image's entrypoint, as in Compose. |
| `deploy.resources.reservations.devices`, `gpus` | An NVIDIA GPU reservation becomes the app's [GPU request](/applications/gpus): `count` sets how many GPUs, and `capabilities` other than `gpu` become its driver capabilities. `count: all` and `gpus: all` import as 1 GPU, and `device_ids` import as that many GPUs without the specific IDs. If the workspace's plan does not allow GPUs, the app is created without them and the import says why. |
| `volumes` | A named volume becomes a Miabi [volume](/storage/volumes) called `<stack>-<volume>`, shared by every service that mounts it. An anonymous volume (`/data`) gets one of its own. A bind mount (`./config:/etc/app`) is skipped. |

Services reach each other by service name on the stack's network, as they did under Compose, so
`redis://cache:6379` keeps working. Every app and volume lands on the same node.

Everything else in the file is ignored: `depends_on`, `healthcheck`, `restart`, `networks`,
`secrets`, `deploy` (except GPU reservations) and `labels`. `ports` and `volumes` can be in their short
form (`"8080:80"`, `data:/data`) or their long one (`target:` / `published:`). The import reports what it
created and what it skipped.

Nothing is deployed yet. Review the apps, mark sensitive variables as secrets, add
[routes](/routes/overview) for the services you want public, then **Deploy all** from the stack
page.

:::tip Compose projects already running
To bring containers you already run with Docker Compose under Miabi without redeploying them, use
[Docker Import](/nodes/docker-import) instead: it adopts the running containers in place.
:::

### Variables in the file

`${VAR}` references are filled in from the **.env** box, and the forms with a default or an error work as
they do in Compose: `${TAG:-3.4.0}` falls back to `3.4.0`, and `${DB_PASSWORD:?required}` stops the import
when the variable is missing. A plain `${VAR}` with no value becomes an empty string, and the import warns
you. Write `$$` for a literal `$`.

The `.env` itself is not kept. Its values reach the apps as plain variables, so mark the sensitive ones as
secrets before you deploy.

## Shared environment

A stack can carry environment variables of its own. **Shared environment → Add variable** (or
**Import .env** to paste `KEY=VALUE` lines) sets one, optionally as a **secret**, which is encrypted
at rest. Every application in the stack receives it on its next deploy.

- **An app's own variable wins.** When a member defines the same key itself, the shared value never
  reaches it. The list flags such a variable as **overridden in** and names those apps, so a value
  that looks set but is ignored does not go unnoticed.
- **Changing a shared variable marks members for redeploy.** Every member already deployed is flagged
  as running older configuration, and the stack page offers **Redeploy** for just those apps rather
  than **Deploy all**.
- **Secret values are masked.** A workspace **Admin** can reveal one; revealing is audited.
- **Vault references work here too.** A shared value can be `${{ secrets.NAME }}`, inserted with
  **Insert secret reference** in the add dialog. Rotating that secret redeploys every member that
  receives it, and the vault won't delete it while the stack still references it. A reference to a
  secret that doesn't exist is flagged **Missing secret**.

## Talking to each other

Applications in a stack resolve each other by name on the stack's own network — the API is `api` to
the worker beside it.

That is **not** a reason to create one, though: every application in a workspace already reaches its
siblings by name on the workspace network, stack or no stack. See
[Pointing one application at another](/applications/environment-variables#pointing-one-application-at-another).
Group apps into a stack because they belong together, not to give them a hostname.

## When to use a stack

Use a stack when several apps:

- **Belong to the same system** — they're deployed, versioned, and reasoned about together.
- **Share configuration** — they read the same [shared environment](#shared-environment),
  [secrets](/applications/environment-variables) and database credentials.
- **Are deployed as a unit** — **Deploy all** ships every member at once.

If an application is genuinely standalone, it doesn't need a stack — create it on its own.

| Scenario | Stack? |
|----------|--------|
| Web + API + worker for one product | Yes — group them |
| A self-contained marketing site | No — standalone app |
| Two unrelated apps that happen to share a server | No — keep separate |

:::note
A stack is a grouping within a single workspace. To isolate entirely separate projects or teams, use separate [workspaces](/workspaces/overview) instead.
:::
