---
sidebar_position: 6
title: Running on Podman (experimental)
description: Install Miabi on a single server that runs Podman 6 instead of Docker Engine, and what is different there.
---

# Running on Podman (experimental)

Miabi can run on **Podman 6 or newer** instead of Docker Engine, on a single server. Apps, databases,
volumes, routes, builds and backups are managed from the same console, in the same way.

:::caution Experimental
Use Docker Engine for production. Podman support is new and covers one server only.
:::

## Requirements

- **Podman 6.0 or newer**, run by root. Rootless Podman is not supported. Check with `podman --version`.
- The **`podman-docker`** package, which provides the `docker` command.
- **systemd**, which starts Podman's API and brings the containers back after a reboot.
- **No Docker Engine on the same server.** Docker's firewall rules block traffic between Podman's
  containers, so the installer refuses a server that has both.
- Ports **80** and **443** free, and a domain pointing at the server, as for
  [any install](/getting-started/installation#requirements).

On distributions that use `dnf` or `zypper`, the installer adds `podman` and `podman-docker` if they
are missing. It then stops if the version it finds is older than 6. On Debian and Ubuntu, install
Podman 6 and `podman-docker` yourself first.

Miabi is tested on AlmaLinux 10 with SELinux enforcing.

## Install

Add `--podman` to the usual command:

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- \
  --podman \
  --domain miabi.example.com \
  --admin-email you@example.com
```

The other [install options](/getting-started/installation#install-options) work as usual, except
`--non-root`. For unattended installs you can set `MIABI_PODMAN=1` instead of the flag.

You only need the flag once. When you upgrade, the installer sees that Miabi already runs on Podman:

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- --upgrade
```

### What the installer changes on the server

| Change | Why |
| --- | --- |
| Enables `podman.socket` | Miabi manages containers through Podman's API. |
| Enables `podman-restart.service` | Without it, no container starts after a reboot. |
| Adds `/etc/systemd/system/podman.socket.d/miabi.conf` | When the socket is restarted, containers that use it, such as Miabi and the runner, are restarted too. Otherwise they would lose their connection to Podman. |
| Loads the SELinux module `miabi_podman`, if SELinux is on | Lets containers use Podman's socket. A container still needs the socket mounted to reach it. |
| Creates `/etc/containers/nodocker` | Hides the notice `podman-docker` prints on every command. |
| Links `/var/run/docker.sock` to Podman's socket, if the link is missing | Miabi connects through this path. |

## Build runner

The [runner](/cicd/runners) installer takes the same flag:

```bash
curl -fsSL https://get.miabi.io/runner | sudo bash -s -- \
  --podman \
  --control-url https://miabi.example.com \
  --token mbr_xxxxxxxx
```

A runner on a separate server with Docker Engine also works with a Miabi that runs on Podman, because
the two only share images through a registry.

## What is not available

- **Cluster mode.** Podman has no Swarm, so there are no service apps and no failover between
  servers. The cluster page shows it as not available. Container replicas on the one server work.
- **More nodes.** The node agent does not install on a Podman server.
- **Rootless Podman, pods and Quadlet.** Miabi does not use them.

## Troubleshooting

### The installer says `docker` is Podman's

The server has `podman-docker` and you did not pass `--podman`. Add the flag to run on Podman, or
remove `podman-docker` to let the installer set up Docker Engine.

### Pushing to a registry with a private certificate fails

Podman does not read Docker's `daemon.json`. Add the registry's CA certificate as
`/etc/containers/certs.d/<registry-host>/ca.crt`. It applies to the next push or pull, without a restart.

### Containers do not start after a reboot

Check that the service that starts them is enabled:

```bash
systemctl is-enabled podman-restart.service
```

## Related

- [Installation](/getting-started/installation)
- [Build runners](/cicd/runners)
- [Upgrading](/upgrades/upgrading)
