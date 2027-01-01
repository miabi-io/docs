---
sidebar_position: 3
title: Node Agent
description: The thin Docker-proxy agent, its outbound-only tunnel and security model, and how to install and run it.
---

# Node Agent

The **node agent** is a small, standalone program (Go module `github.com/miabi-io/agent`) that connects a remote Docker host to your Miabi control plane. It is intentionally thin: it is a **Docker proxy** that exposes only the local Docker socket and nothing else.

![A node's agent status and connection details](/img/screenshots/node-agent.png)

## What the agent does

The agent has one job — let the control plane drive Docker on the remote host. It:

- Dials the control plane over an **outbound WebSocket tunnel**.
- Authenticates with the node's [join token](/nodes/adding-a-node#about-the-join-token) each time it connects.
- Relays Docker API calls (pull, create, start, stop, inspect, prune…) to the **local Docker socket**.
- Reports node status, container state, and resource usage back over the same tunnel.
- **Says which node it is.** On connect it reads its own Docker `/info` — over the socket it already
  has — and reports the host's name and, in [cluster mode](/nodes/cluster-mode), its **swarm node
  id**. The control plane cannot work that out for itself, and without it a service's replica cannot
  be traced back to the node running it, so its logs and metrics become unreachable. The node is the
  authority on which node it is.
- **Forwards gateway analytics.** On a node that runs its own [gateway](/nodes/adding-a-node#connectivity), it drains the gateway's request events from the node-local Redis to the control plane, so those apps appear in [Workspace Analytics](/operations/analytics).

It runs no scheduling logic of its own — all decisions live in the control plane. That keeps the agent tiny and easy to audit.

### The agent needs no host paths mounted

The install command mounts **only** the Docker socket, and that is deliberate. In particular you do
**not** need to bind `/proc` or `/mnt` to give Miabi visibility into the host:

- **Host CPU and memory.** `/proc/stat` and `/proc/meminfo` are not namespaced — a container reads
  the *host's* values. Miabi samples a node by running a short-lived `busybox` on it through the
  Docker API, so a node's real CPU and memory appear on its node page and on the admin dashboard
  with no extra mounts and no agent upgrade. The figure is cached for up to a minute, because each
  sample costs a container start.

  :::note A node that is itself a container
  `/proc` is not **cgroup**-aware: a node running as a container or a memory-limited VM reports the
  machine underneath it, not its own limit. Miabi checks each sample against Docker's `MemTotal`
  (which *is* cgroup-aware) and, when they disagree, labels the node page **"Physical host this node
  runs on"** and leaves that node out of the fleet totals — otherwise several nodes on one box would
  each add that box's whole usage.
  :::
- **[Storage class](/storage/storage-classes) directories.** A bind's source path is resolved
  by the node's own Docker daemon, so `/mnt/ssd1` means the node's `/mnt/ssd1` — the agent never
  touches it.

Both work identically on nodes reached without an agent at all (a swarm member, or a node exposed
over TCP), because both go through the Docker API rather than through the agent's own filesystem.

## Security model

The agent is designed to be safe to run on hosts behind NAT or a firewall:

- **Outbound only.** The agent initiates the connection; the node needs **no inbound ports** open. The control plane never connects *to* the node.
- **Local socket only.** The agent exposes the host's Docker socket to the tunnel and nothing more — no shell, no arbitrary file access, no extra listeners. The in-console [shell into an app](/applications/shell-and-processes) is a Docker exec through that socket, not a shell on the host.
- **Token-authenticated.** The node's join token authorizes the agent on every connection. Miabi keeps only its hash; **Regenerate token** on the node page invalidates the old one.
- **Encrypted transport.** With an `https://` control URL, the WebSocket tunnel runs over TLS to the control plane.

:::caution
Exposing the Docker socket is equivalent to root on the host. Run the agent only on machines you trust and control, and protect the join token like any other secret.
:::

## Installing and running the agent

The agent is configured through **environment variables** (with equivalent CLI flags for the bare
binary — see [Binary](#binary)). The two required values are:

| Variable | Description |
|----------|-------------|
| `MIABI_CONTROL_URL` | Your control plane's base URL, e.g. `https://miabi.example.com` |
| `MIABI_NODE_TOKEN` | The node's join token (`mbn_…`), shown once when you added the node |

After you create the node in the console, Miabi shows the exact command for that node. Copy it and
run it on the host:

```bash
curl -fsSL https://get.miabi.io/agent | sudo bash -s -- \
  --control-url https://miabi.example.com --token mbn_xxxxxxxx
```

### Install script

The install script installs **Docker Engine** when the host has none (the same way the
[Miabi installer](/getting-started/installation) does), starts the agent, and confirms it
stayed up. It installs the agent's newest stable release, read from
[versions.miabi.io](https://versions.miabi.io).

| Flag | Variable | Description |
|------|----------|-------------|
| `--control-url` | `MIABI_CONTROL_URL` | Control plane base URL. |
| `--token` | `MIABI_NODE_TOKEN` | The node's join token. |
| `--token-file` | — | Read the token from a file instead, so it stays out of shell history. |
| `--version` | `AGENT_VERSION` | Pin a release, e.g. `v%AGENT_VERSION%`. |
| `--image` | `MIABI_AGENT_IMAGE` | A full image reference, for a mirror or private registry. Skips the version lookup. |
| `--name` | `MIABI_AGENT_NAME` | Container name (default `miabi-agent`). |
| `--ca-cert` | `MIABI_CA_CERT_FILE` | CA that signed the control plane's certificate. See [Private certificate authorities](#private-certificate-authorities). |
| `--insecure` | `MIABI_AGENT_INSECURE_SKIP_VERIFY` | Skip TLS verification. Last resort. |
| `--env` | — | Any other [agent variable](#all-settings), as `KEY=VALUE`, e.g. `MIABI_NODE_NAME=edge-1`. Repeatable. |
| `--env-file` | — | A file of `KEY=VALUE` lines for the agent. Repeatable. |
| `--upgrade` | — | Replace the running agent. See [Upgrading an agent](#upgrading-an-agent). |
| — | `MIABI_SKIP_DOCKER_INSTALL` | `1` never touches the host's packages; Docker must already be there. |

The token is passed to the container through a private env file, never on the `docker run` command
line, where any user on the host could read it in the process list. Run with no values on an
interactive shell and the script prompts for them.

The script replaces an existing agent safely: it pulls the new image first, keeps the old container
(renamed `miabi-agent-old`) until the new one has stayed up, and starts the old one again if it does
not.

### Other install methods

The script is a wrapper around one container. To run that container yourself, for example from your
own configuration management:

```bash
docker run -d --name miabi-agent --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --label io.miabi.part-of=miabi --label io.miabi.role=agent \
  --label io.miabi.managed-by=external --label io.miabi.protected=true \
  -e MIABI_CONTROL_URL=https://miabi.example.com \
  -e MIABI_NODE_TOKEN=mbn_xxxxxxxx \
  miabi/agent:%AGENT_VERSION%
```

The labels keep the agent out of the [Docker import](/nodes/docker-import) list and stop Miabi
from offering to stop or remove it. With Docker Compose, put the same settings in a service and upgrade
it with `docker compose pull && docker compose up -d`. To run the agent as a host process instead, use
the [binary](#binary).

### Binary

Pre-built binaries are published for **Linux and macOS** (amd64 and arm64) on each
[release](https://github.com/miabi-io/agent/releases). Use them to run the agent as a host process —
under systemd or launchd — on a node where you would rather not add a container to supervise the
containers.

:::note
There is no Windows build, deliberately. The agent reaches Docker over a **unix socket** or **TCP**,
and Windows serves its daemon on a **named pipe** — a Windows binary would build cleanly and then
fail to find Docker on every machine it ran on.
:::

Pass the same environment:

```bash
MIABI_CONTROL_URL=https://miabi.example.com \
MIABI_NODE_TOKEN=mbn_xxxxxxxx \
./miabi-agent
```

Or use the equivalent flags — each defaults to its environment variable, and a flag wins when both are set:

```bash
./miabi-agent \
  --control-url https://miabi.example.com \
  --token mbn_xxxxxxxx
```

### All settings

| Flag | Variable | Default | Description |
|------|----------|---------|-------------|
| `--control-url` | `MIABI_CONTROL_URL` (falls back to `MIABI_API_URL`) | — | Control plane base URL. Required. |
| `--token` | `MIABI_NODE_TOKEN` | — | The node's join token. Required. |
| `--ca-cert` | `MIABI_CA_CERT` | — | CA that signed the control plane's certificate: a path, base64, or PEM. See [Private certificate authorities](#private-certificate-authorities). |
| `--insecure` | `MIABI_AGENT_INSECURE_SKIP_VERIFY` | `false` | Skip TLS verification. Last resort. |
| — | `DOCKER_HOST` | `unix:///var/run/docker.sock` | The local Docker endpoint (`unix://` or `tcp://`). |
| — | `MIABI_DEV_MODE` | `false` | Debug-level, human-readable logs instead of JSON. |

The analytics forwarder takes its settings from the control plane. `MIABI_NODE_NAME`,
`MIABI_GATEWAY_REDIS_ADDR`, `MIABI_GATEWAY_REDIS_PASSWORD` and `MIABI_ANALYTICS_STREAM` override them
if you need to pin one by hand. The older names `MIABI_NODE_SLUG` and `GATEWAY_REDIS_PASSWORD` are still
read when the new ones are unset.

:::tip
Run the agent under a process supervisor (systemd `Restart=always` or `--restart unless-stopped`) so it reconnects automatically after reboots or transient network drops.
:::

## Private certificate authorities

If your control plane serves a **self-signed** or **private-CA** certificate, the agent will refuse
to connect:

```
agent disconnected  error="tls: failed to verify certificate:
                          x509: certificate signed by unknown authority"
```

This is the single most common agent failure, and the reason is worth stating plainly: **the host may
trust your CA, but the agent container does not.** The container ships its own certificate bundle,
which has never heard of your authority. `curl` works on the node and fails inside a container — same
machine, different trust store.

There are two ways out, and they are **not** equivalent:

| | What the agent does |
|---|---|
| **`MIABI_CA_CERT`** | Trusts **this** authority. Verification still happens, anchored on your CA — a forged certificate is still rejected. |
| `--insecure` | Trusts **any** certificate. No verification at all. Anyone able to intercept the connection can impersonate a control plane that drives Docker on this node. |

**Prefer the first.** `--insecure` (env `MIABI_AGENT_INSECURE_SKIP_VERIFY=true`) exists as a last
resort for someone who cannot get their CA onto the node.

### Supplying the CA

`MIABI_CA_CERT` accepts three forms, and the agent works out which:

**A file path** — usually the best option. With the install script, pass `--ca-cert` the file the
node already trusts:

```bash
curl -fsSL https://get.miabi.io/agent | sudo bash -s -- \
  --control-url https://miabi.example.com --token mbn_xxxxxxxx \
  --ca-cert /etc/pki/ca-trust/source/anchors/my-ca.crt
```

The script copies it to `/etc/miabi/agent/ca.crt`, mounts it read-only and sets `MIABI_CA_CERT`. With
plain Docker, mount the file yourself so it stays correct when the CA is rotated on the hosts:

```bash
docker run -d --name miabi-agent --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /etc/pki/ca-trust/source/anchors/my-ca.crt:/etc/pki/ca-trust/source/anchors/my-ca.crt:ro \
  -e MIABI_CONTROL_URL=https://miabi.example.com \
  -e MIABI_NODE_TOKEN=mbn_xxxxxxxx \
  -e MIABI_CA_CERT=/etc/pki/ca-trust/source/anchors/my-ca.crt \
  miabi/agent:latest
```

**Base64** — a flat, transport-safe token. A certificate is multi-line, and an environment variable
is a poor place for newlines: they survive some transports and not others, and a PEM whose line
breaks were eaten is not a PEM at all.

```bash
-e MIABI_CA_CERT="$(base64 -w0 < my-ca.crt)"
```

**The PEM itself**, inline, for a hand-run agent.

The CA is **added** to the system trust pool, not swapped for it — an agent trusting a private CA can
still verify a public certificate later.

:::caution
Trusting a CA does **not** skip the hostname check. A certificate that does not name the address the
agent dials will still be rejected (`cannot validate certificate for <host>`), however well its
authority is trusted. Issue a certificate whose SANs include your control plane's hostname.
:::

### In a cluster

When you deploy agents from **Clusters → *a swarm cluster* → Manage cluster nodes**, the dialog offers
the same three choices — trust a CA file already on the nodes, paste a certificate, or skip
verification — and Miabi can fetch the certificate your control plane currently serves so you do not
have to find it. Whichever is in force stays visible on the cluster's page, so a workaround taken once to get a
self-signed certificate working cannot quietly become permanent. See
[Cluster mode](/nodes/cluster-mode#manage-cluster-nodes).

## Verifying the connection

Back in the console, the node flips to **online** once the tunnel is up and the Docker socket responds. From there it becomes an eligible scheduling target. If it stays offline, check the agent's logs, the host's outbound network access, and that the token is the node's current one — after **Regenerate token**, the old token is rejected.

## Keeping the agent current

Miabi checks once a day whether a newer agent has been released, and shows the answer on
**Admin → Nodes**. It only ever notifies — it never upgrades an agent for you. The agent is the
control plane's only route to its host, so an agent that replaced itself and came back broken would
take the node's remote management with it. That is a decision for a human with a shell.

The **Agent** column carries one of three badges:

| Badge | Meaning | Urgency |
|---|---|---|
| **Update** | A newer release exists. | None. This agent is supported. |
| **Security update** | A newer release exists, and the newest one is a security release. | Upgrade soon. |
| **Unsupported** | The agent is older than the minimum this control plane supports (**0.4.0**). | Upgrade it. |

An agent below the minimum still connects, deploys and reports healthy — but it does not forward its
node gateway's request events, so the node contributes nothing to
[Workspace Analytics](/operations/analytics) and its traffic is simply missing from the graphs.

A node with no badge is either current or has never reported a version. Miabi deliberately shows
nothing rather than guessing: an install that cannot reach versions.miabi.io must not have its whole fleet
painted as out of date. The **Unsupported** verdict is decided locally against the minimum, so it
stays accurate on an air-gapped install where the release check has never succeeded.

Only stable releases are offered. Release candidates and betas are filtered out by version as well as
by channel, so a candidate cannot reach your nodes even if it is published to the wrong channel.

### Upgrading an agent

On the node's page, **Upgrade** beside the agent version shows the command to run on that host:

```bash
curl -fsSL https://get.miabi.io/agent | sudo bash -s -- --upgrade --version v%AGENT_VERSION%
```

It needs no new token: the script reads the control-plane URL, token, CA, TLS setting and any `--env`
values back from the running agent (a flag you pass overrides one). It pulls the new image **before** touching the
old container, so a failed pull changes nothing, and if the new agent does not stay up it starts the
old one again and exits with code `6`. The console fills `--version` with the newest release Miabi knows
of. Leave it out and the script picks the newest stable release itself.

If you run the agent with Docker Compose, upgrade it with `docker compose pull && docker compose up
-d`, which keeps the environment you configured.

## Related

- [Adding a node](/nodes/adding-a-node)
- [Nodes overview](/nodes/overview)
- [Upgrading Miabi](/upgrades/upgrading)
