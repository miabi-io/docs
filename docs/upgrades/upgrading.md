---
sidebar_position: 2
title: Upgrading
description: The upgrade procedure for a stack or Compose install, what to do when the new version does not come up, and per-version notes.
---

# Upgrading

Upgrading is pulling a newer image and recreating the containers. Miabi applies its own migrations
on startup — see [Overview](/upgrades/overview) for what happens while it does.

## Back up first

Migrations modify your schema and data in place, and Miabi does **not** dump the database for you
before an upgrade. A rolled-back image does not undo a migration, so a dump taken just before is your
way back. On a stack install, take one from the host:

```bash
sudo miabi system backup                     # writes /etc/miabi/backups/miabi-<version>-<time>.dump
sudo miabi system backup --dir /mnt/backups  # or somewhere else
sudo miabi system backups                    # list the dumps
```

This is a `pg_dump` of the control-plane database only: not volumes, certificates, tenant data or
the manifest. It needs only PostgreSQL running, not the panel. The dump's secrets decrypt only with
the encryption key in `/etc/miabi/miabi.yaml`, so keep a copy of that file with it. For off-host
recovery of the whole platform, use [Platform backup](/administration/platform-backup); for
what runs inside workspaces, see [Backups](/storage/backups).

### Restoring a dump

```bash
sudo miabi system restore miabi-%MIABI_VERSION%-20261017T120000Z.dump
```

Give a path, or a bare name from `system backups`. Miabi stops the control plane, loads the dump into
a scratch database, swaps it in only once it loaded cleanly, and starts the control plane again.
Everything written since the dump is replaced.

- The current database is dumped first, labelled `pre-restore`, so a restore can itself be undone.
  The five newest `pre-restore` dumps are kept; dumps you took yourself are never deleted.
- A dump taken by a **newer** Miabi than the one running is refused, since the control plane only
  migrates forward. Upgrade to that version first, or pass `--force`.
- `--yes` skips the confirmation prompt.

If you run the installer image instead of the CLI, the same commands are `db-backup`, `db-backups`
and `db-restore`. Their default directory, `backups/` beside the manifest, is inside the `/etc/miabi`
mount, so the dumps land on the host:

```bash
docker run --rm -it \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /etc/miabi:/etc/miabi \
  miabi/miabi:%MIABI_VERSION% db-backup
```

## Upgrade procedure

How you upgrade depends on who owns the containers. Miabi labels every one of them, so it always
knows — and refuses to act on a stack it does not own.

- **Installer / `docker run`** (what `get.miabi.io` builds) → `sudo miabi system upgrade`, or
  `docker run … miabi/miabi:<tag> upgrade` if you installed without the CLI. Miabi replaces its own
  container, rolling back if the new one does not come up. (`update` still works, deprecated.)
  Re-running the [install command](#upgrading-with-the-install-command) upgrades the CLI too.
- **Compose**, if you set it up yourself → bump `MIABI_IMAGE` in `.env`, then `docker compose pull && docker compose up -d`.

If you are not sure which you have, ask:

```bash
docker inspect miabi --format '{{index .Config.Labels "io.miabi.managed-by"}}'
# miabi   → installed by `miabi system setup`
# compose → Compose install
```

## Upgrading

![`sudo miabi system upgrade` rolling the control plane forward in a terminal](/img/screenshots/upgrade-terminal.png)

```bash
sudo miabi system upgrade
```

:::note The first upgrade converts your manifest
An install created before `install.miabi.io/v1` has a flat `/etc/miabi/miabi.yaml` starting
`version: 1`. The first whole-stack `miabi system upgrade` (no component named) rewrites it as the current
document and keeps the original as `miabi.yaml.bak` — even when the stack is already at the target
version. Upgrading a single component, such as `miabi system upgrade miabi-gateway`, never converts. Nothing else changes — every value is carried across and none is regenerated — but
an older CLI cannot read the new file, so keep the copy if you may roll the CLI back.
:::

`miabi system upgrade` rolls the stack to the **latest published Miabi release**, looked up when the command
runs. The version is not baked into the CLI: the CLI releases on its own cadence, so a build-time pin
would freeze every install at whatever was current when that CLI was built — and an older CLI could
never install today's Miabi. To choose a version yourself, or to upgrade with no network:

```bash
sudo miabi system upgrade --version %MIABI_VERSION%     # or v%MIABI_VERSION% — the leading v is optional
sudo miabi system upgrade miabi-gateway --version %GATEWAY_VERSION%
sudo miabi system upgrade --image registry.example.com/miabi:%MIABI_VERSION%
```

`--version` swaps **only the tag** on the component's current reference, so a private registry and
non-Miabi components (the gateway) keep working. `--image` replaces the reference outright; the two
cannot be combined.

Miabi pulls the image, replaces the running control plane and waits for it to come back healthy.

:::caution Don't pin to a floating tag
`latest`, `edge`, `main` and friends are refused a clean rollback. The rollout skips its automatic
rollback when the previous reference equals the new one — so a failed `:latest` upgrade has no
distinct previous image to return to. Drift detection compares references too, so an old `:latest`
and a new one look identical and the next upgrade reports "already at" without doing anything.
Miabi warns when you use one.
:::

**It can replace its own container** because the thing driving the upgrade is not that container —
it is the `miabi` binary on the host. That is the whole reason Miabi owns its containers rather than
letting Compose own them.

### Upgrading with the install command

`miabi system upgrade` moves the stack, not the `miabi` CLI itself. To upgrade both in one step:

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- --upgrade
```

It installs the newest stable `miabi` CLI over the old one, then runs `miabi system upgrade` against
your existing `/etc/miabi/miabi.yaml`, with the same health check and automatic rollback. It needs
no domain or email: everything is read from the manifest. Pin the release with
`--version %MIABI_VERSION%`, and add `--yes` in automation. A failed upgrade exits with code `6`
(see [exit codes](/getting-started/installation#exit-codes-and-result-line)).

The same command can change the control plane's configuration as it upgrades, with the flags the
installer takes:

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- --upgrade \
  --env MIABI_PLAN_ENFORCEMENT=true --license-file /root/miabi.license
```

`sudo miabi system upgrade` takes `--env`, `--env-file`, `--gateway-env`, `--allow-env` and
`--license-file` too. They apply to a whole-stack upgrade only, not to one named component. When the
stack is already at the target version, the upgrade asks before applying the environment changes
(or applies them with `--yes`).

:::note Re-running the plain install command
Running the original install command again (without `--upgrade`) still works: it runs
`miabi system setup` against your manifest. Pass the **same domain** you installed with, since
`setup` writes it to the manifest. Unlike `--upgrade`, `setup` does **not** roll back when the new
control plane fails to come up healthy, so prefer `--upgrade`.
:::

### Upgrading in maintenance

Add `--maintenance` to keep users out while the control plane is replaced:

```bash
sudo miabi system upgrade --maintenance
sudo miabi system upgrade --maintenance --maintenance-level read_only
```

It opens a [maintenance window](/operations/maintenance) with work paused just before the
rollout, so no deploy, pipeline or backup starts against a schema that is about to change, and
ends it once the new control plane is healthy. Users see the maintenance screen (or, with
`read_only`, a read-only console) instead of errors. Applications keep running either way.

If the rollout fails, maintenance stays on so you can check the platform first; end it from
**Admin → Maintenance** or with `sudo miabi system maintenance end`. A control plane older than the
maintenance feature cannot open the window: the upgrade warns and goes ahead without it.

To announce an upgrade in advance instead, [schedule the maintenance](/operations/maintenance#scheduling)
first and run the upgrade inside its window.

### If the new version does not come up

The rollout is not a blind cutover:

1. For components that can safely run a second copy (the gateway), the new image is started under a
   throwaway name first, watched, and only promoted once it is **healthy** — a gateway that boots but
   serves nothing never reaches the live one.
2. The previous image is remembered before anything is replaced.
3. If the new container never becomes healthy, the previous image is **restored automatically** and
   the manifest is reverted, so `miabi.yaml` never claims a version that is not running.

```
verifying
rolling-back  miabi did not become healthy within 1m30s
rolled-back   … rolled back to miabi/miabi:1.3.0, which is running
```

:::caution A rollback is recovery, not undo
Restoring the previous **image** does not undo a schema **migration** the new version already
applied. Miabi's migrations are additive, so an older binary against a newer schema generally works —
but the supported recovery path for a genuinely bad upgrade is still to
[restore the pre-upgrade dump](#restoring-a-dump). See [Downgrades](/upgrades/overview#downgrades-are-not-supported).
:::

### Restarting without upgrading

A restart re-reads what is on disk — most usefully the gateway's `goma.yml`, which Goma does **not**
hot-reload (it watches its providers directory, not its base config):

```bash
sudo miabi system restart miabi-gateway  # or `miabi system restart` for the whole stack
```

The config is validated before anything is stopped, so a broken edit cannot take the gateway down.
A restart cannot apply a *manifest* change — that needs `miabi system setup`, which recreates — and it
says so rather than leaving the edit looking ignored.

### Changing anything else

Everything else — the gateway version, the registry, `TZ`, the log level — lives in
`/etc/miabi/miabi.yaml`. Edit it and re-run:

```bash
sudo miabi system setup
```

Environment variables need no hand-editing at all:

```bash
sudo miabi system env set MIABI_LOG_LEVEL=debug       # control plane
sudo miabi system env set GOMA_LOG_LEVEL=debug --gateway
sudo miabi system env unset MIABI_SMTP_HOST
sudo miabi system apply
```

Each edit shows the change and saves it; `system apply` then recreates only the components whose
environment moved, once each however many edits you made. Pass `--apply` to an edit to do both in one
step.

The converge is idempotent: components whose configuration did not change are left alone, and only
what actually changed is recreated. Bumping PostgreSQL is therefore something you ask for by name,
not a side effect of upgrading the panel.

## Upgrading a Compose install (if you set one up yourself)

A Compose install is yours to drive: Compose owns those containers, so `miabi system upgrade` refuses to
touch them, and the one-line installer no longer manages Compose — run on a host with a Compose
stack, it stops and tells you to upgrade it yourself.

Set the **image** in `.env`, then recreate:

```bash
# 1. Back up first (see https://docs.miabi.io/storage/backups)

# 2. Point .env at the new release
# MIABI_IMAGE=miabi/miabi:%MIABI_VERSION%

# 3. Pull and recreate
cd /opt/miabi && docker compose pull && docker compose up -d

# 4. Watch the logs for the migration confirmation
docker compose logs -f miabi
```

:::caution
The variable Compose reads is `MIABI_IMAGE` (an image reference, e.g. `miabi/miabi:%MIABI_VERSION%`, with
no leading `v`). `MIABI_VERSION` is an **installer** variable — the server and `compose.yaml` never
read it, so setting it in `.env` does nothing. The gateway, PostgreSQL and Redis images are pinned in
`compose.yaml` itself; bump those there when a release asks you to.
:::

:::note Moving to the managed stack
The Compose stack and the managed stack use **different volumes**. To switch, back up, run
`docker compose down`, re-run the installer with `MIABI_FORCE_STACK=1`, then restore the backup into
the new stack — otherwise you get an empty database.
:::

Wait for a line similar to **`database migrations applied`** in the logs. Once it appears, the schema and data steps are complete and the instance is running the new version.

## Version notes

### Goma Gateway 0.14 — forwarded headers are only believed from a trusted proxy

Miabi now provisions **Goma Gateway 0.14**, which brings the `oidc` middleware and one change that
can break a working install.

The gateway used to trust `X-Forwarded-Proto` and `X-Forwarded-For` from anyone. It now believes them
only when the request arrives from an address listed in its `proxy.trustedProxies`. That is the
correct behaviour — without it any client can forge those headers and spoof its own IP — but it
changes what happens when something terminates TLS *in front of* the gateway.

**Who is affected:** installs where Cloudflare, nginx, HAProxy or a cloud load balancer terminates
TLS and forwards plaintext to the gateway, and whose `goma.yml` has no `proxy:` block.

**What breaks:** the gateway sees a plaintext hop, decides the request is not HTTPS, and the
`redirectScheme` middleware redirects it — back to the terminator, which forwards plaintext again.
The request loops until the client gives up. Miabi puts that middleware on the **built-in container
registry** route, so `docker push` and `docker pull` are usually the first thing to fail.

**The fix** is to tell the gateway what is in front of it, in `goma.yml`:

```yaml
proxy:
  enabled: true
  trustedProxies:
    - "192.0.2.10"        # your terminator's own address
    # For Cloudflare, use its published ranges: https://www.cloudflare.com/ips/
  ipHeaders:
    - "CF-Connecting-IP"  # keep first when behind Cloudflare
    - "X-Forwarded-For"
```

`trustedProxies` must not be empty — an empty list with `enabled: true` is rejected at load, since
nothing would separate a proxy from a client that simply sends the header itself. Don't list a broad
private range such as `10.0.0.0/8`: app containers live in it, and any of them could forge its address.

If you cannot configure that, `MIABI_REGISTRY_HTTPS_REDIRECT=false` drops the redirect from the
registry route as an escape hatch. It is the lesser fix: it stops the loop without giving the gateway
the real client IP, which request logging, rate limiting and IP allowlists all depend on.

:::note Not affected
An install where the gateway itself terminates TLS — the default Compose and `miabi system setup`
topologies — needs no change. The connection really is HTTPS, so no forwarded header is consulted.
:::

### Trusted proxies default to Miabi's private network

`MIABI_TRUSTED_PROXIES` used to mean "trust forwarded client IPs from anyone" when left empty, so a
client reaching the control plane directly could claim any address and slip past rate limits, IP
allowlists and API-key IP restrictions. Unset, Miabi now trusts only its private network (where the
gateway connects from) and loopback, found at startup.

**Who is affected:** Compose installs that left the variable empty. Installs made with the install
command already set it and see no change.

**What to check:** after upgrading, the startup log names the networks it trusts. If a reverse proxy on
the host talks to Miabi directly instead of through the gateway, set the variable explicitly — see
[Trusted proxies](/getting-started/configuration#trusted-proxies).

**Compose files:** the bundled `compose.yaml` and `compose.traefik.yaml` now pin `miabi-internal` to
`10.62.0.0/16`, as an installed stack does. When you adopt the new file, `docker compose up` recreates
that network with the new subnet and restarts the stack's containers on it; no data is touched. If
`10.62.0.0/16` is already used on your host or LAN, change the `ipam` subnet in the file and set
`MIABI_TRUSTED_PROXIES` to the same range.

### Each install gets its own IPv6 prefix

`miabi system setup` now generates a random IPv6 `/48` for the install and keeps it in
`spec.networking.pool.ipv6UlaPrefix`. Every network's IPv6 `/64` is derived from it, so the
addressing no longer depends on Docker's choice. See
[The install's IPv6 prefix](/networking/networks-and-subnets#the-installs-ipv6-prefix).

**Who is affected:** installs upgraded with `miabi system setup` or `miabi system upgrade`. The prefix
is generated on the next run, even with IPv6 off, and never changes afterwards.

**What changes on upgrade:** nothing on networks that already exist; Docker keeps their IPv6 subnets.
Workspace networks created afterwards get derived `/64`s. If the private network has IPv6 on and
`MIABI_TRUSTED_PROXIES` still holds the old default (`10.62.0.0/16,fc00::/7`), it is narrowed to that
network's own `/64`; a value you set yourself is left alone.

**What to check:** with IPv6 on, the server now refuses to start if two networks would derive the
same `/64`, most often because `MIABI_NETWORK_SUBNET_PREFIX` is above `/24`. To move the platform
networks onto their derived `/64`s, run `miabi system setup --renumber-ipv6` at a quiet moment.

### Container registry — deleting needs its own level

API keys now get registry access as one of three levels, each including the ones before it:
**Pull** (`registry_read`), **Pull and push** (`registry_write`) and the new **Pull, push and delete**
(`registry_delete`). See [Registry-only keys](/security/api-tokens#registry-only-keys).

**Who is affected:** scripts or CI jobs that delete images with a **Registry: Push** (`registry_write`) or
**Deploy** key, through the registry's own API (`DELETE /v2/<name>/manifests/<digest>`). Those keys used to
be allowed to delete, and now get `403 Forbidden`.

**The fix:** create a key with **Pull, push and delete**, or with **Write**. Scopes can't be changed on an
existing key.

Also in this release:

- A **Registry: Push** key can push without also carrying **Registry: Pull**. Before, `docker push` failed
  with `403`, because docker checks which layers the registry already has before it uploads.
- Registry-only keys can call the workspace's registry routes of the API (`…/registry/…`), not just
  `docker login`.
- Deleting is no longer refused when the workspace is over its registry quota, since deleting is how it gets
  back under it.

## Where to go next

- [Overview](/upgrades/overview) — update notifications and the migration model.
- [Back up first](#back-up-first) — restoring the pre-upgrade dump is the supported recovery path.
- [Platform backup](/administration/platform-backup) — off-host recovery of the whole platform.
- [Platform Settings](/operations/platform-settings) — instance-wide configuration.
