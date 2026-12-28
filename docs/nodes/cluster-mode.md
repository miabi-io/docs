---
sidebar_position: 4
title: Cluster Mode
description: Run apps across nodes on an encrypted overlay network — requirements, enabling, managed nodes, placement, and diagnostics.
---

# Cluster Mode

**Cluster mode** is Miabi's optional orchestration layer for running workloads across multiple nodes. It is built on **auto-detected Docker Swarm**, and gives you cross-node networking, service deployments, and automatic rescheduling — while keeping the [single-node](/nodes/overview) experience trivial for everyone who doesn't need it.

![Cluster mode settings](/img/screenshots/cluster-mode.png)

## Single-node default vs cluster

By default, Miabi runs your nodes as **standalone Docker** hosts and deploys plain containers. Each node is an island: an app can reach a database **on the same node**, and Miabi enforces that — it refuses to attach an app to a database on a different node, because the workspace network is node-local and the name simply would not resolve. The same applies between two applications: a manifest whose app [addresses a sibling](/cicd/manifest-reference#addressing-another-application) on another node is refused at apply, for the same reason.

**Cluster mode** removes that limit. Your nodes become one fabric: apps, databases and sibling applications reach each other **across hosts** by name, over an encrypted overlay.

Nothing changes for single-node installs. Cluster mode is opt-in, and plain Docker stays first-class.

## Before you enable it

Miabi runs a **preflight check** when you open the enable dialog, and it will tell you if this host cannot do the job. Two requirements are worth knowing up front, because both fail in the same confusing way — the swarm forms, names resolve, and then every connection between nodes times out.

### The manager must be a Linux host

Docker Desktop, OrbStack and Rancher Desktop run the Docker daemon **inside a Linux VM**. Container networking lives inside that VM, behind the host's network stack — and Swarm's data plane cannot get in:

- **VXLAN** (`4789/udp`) is never delivered to the VM; it only receives explicitly *published* ports.
- **IPSec** is IP protocol 50, not a port at all, so there is nothing to forward.

The swarm will form and cross-node DNS will resolve. Then every connection between nodes will hang. **Single-node cluster mode works fine** on these engines — this is specifically about spanning hosts. For multi-node, run the manager on a Linux host with a routable address.

Miabi detects this and says so before the swarm exists.

### Ports open between every pair of nodes

| Port | Purpose | Symptom if blocked |
|---|---|---|
| `2377/tcp` | Cluster management (managers only) | Nodes cannot join |
| `7946/tcp` + `7946/udp` | Gossip and service discovery | Cross-node DNS does not resolve |
| `4789/udp` | VXLAN — the overlay data plane | Names resolve, every connection times out |
| **`esp` (IP protocol 50)** | IPSec for the encrypted overlay | **Identical to a blocked 4789** |

That last row is the one people miss. Miabi creates the workspace overlay **encrypted**, so its data plane is IPSec — and ESP is a *protocol number*, not a port. A firewall or cloud security group that happily opens `4789/udp` will still drop every packet.

```bash
sudo ufw allow 2377/tcp
sudo ufw allow 7946/tcp && sudo ufw allow 7946/udp
sudo ufw allow 4789/udp
sudo ufw allow proto esp from <peer-ip>      # IP protocol 50
```

:::caution
Swarm has **no NAT traversal**. Each node dials the others directly on the ports above. A node behind NAT or CGNAT cannot join a swarm, however it was added to Miabi — the outbound agent tunnel does not help here, because Swarm does not use it.
:::

## Enabling cluster mode

Cluster mode is a platform-admin action (see [Platform Administration](/administration/platform-admin)):

1. Open **Clusters** in the admin console, open the **default** cluster and choose **Enable Swarm**.
2. Read the preflight findings.
3. Set the **advertise address** — the address swarm peers reach this manager on.

Name the cluster and give it a location code (for example `Frankfurt` · `eu-central`) with **Edit** on the same page.

Miabi initializes (or adopts an existing) Docker Swarm and promotes the control-plane node as a manager. If a host is already part of a swarm it is recognized rather than reinitialized.

## Swarm in other clusters

![A cluster's Docker Swarm tab: Swarm status, node agents and the network check](/img/screenshots/cluster-swarm.png)

Every node you add is a standalone cluster of its own. To run another swarm, for example in a second
region, open that node's cluster under **Clusters** and choose **Enable Swarm**. Miabi initializes the
swarm on the node over its agent tunnel, so the control plane never opens a connection into that
network. Join more nodes from the same page.

A cluster other than the default one only takes and releases **empty** nodes: a node with apps,
databases or volumes is refused when it would join or leave, and Swarm is enabled or disabled only on
an empty cluster. Its workspace networks are overlays from the start, so there is nothing to migrate.
To bring a node that already runs workloads into a swarm, join it to the default cluster, which accepts
it, or enable Swarm on an empty node in that location instead.

Each cluster has its own agent service and token, and deploys to a slow cluster cannot take every
worker slot while deploys to other clusters wait.

A swarm outside the default cluster serves its own public traffic through its own gateways; see
[Gateways in a swarm cluster](#gateways-in-a-swarm-cluster). Nodes of the default cluster never run a
gateway of their own: the control plane's gateway serves every app there.

## Gateways in a swarm cluster

### The gateway node

One member of a remote swarm, by default its manager, is the cluster's **gateway node**. Its Goma
gateway serves every route of the cluster and reaches the apps over the [ingress
overlay](/networking/networks-and-subnets#the-ingress-overlay), wherever Swarm placed them. DNS
records for the cluster's routes point at its [public address](#public-address).

Connectivity follows that choice: the gateway node is **Edge gateway** and every other member is
**Cluster gateway**, including nodes you joined by hand. A node page refuses a change that contradicts
it, and names the cluster page as the place to change it.

To move the gateway, open the cluster and choose **Gateway → Change**, then pick any member that has
joined the swarm. Miabi deploys the gateway on the new node first, then removes it from the old one,
and rotates the cluster's gateway token, so the old node stops receiving the cluster's config even
while it is offline. Point DNS, or your load balancer, at the new node if its address differs.

### Polling gateways

Every gateway fetches its cluster's routes from the control plane, at
`/api/v1/providers/<cluster>` with the cluster's gateway token. **Polling gateways**, on the cluster's
page, lists each one that did:

![A swarm cluster's Gateway card: the gateway node, the ingress overlay and the polling gateways](/img/screenshots/cluster-gateways.png)

| Status | Meaning |
|---|---|
| **In sync** | Holds the config the cluster would serve it now |
| **Syncing** | Polling, but holds an older config; it picks up the change on its next poll |
| **Offline** | Has not polled for over two minutes |
| **Not serving** | Still polling from a node that is no longer one of the cluster's gateways |

A route change reloads every gateway that polled in the last two minutes, so they all switch together.

### Additional gateways (high availability)

A single gateway node is a single point of failure for the cluster's traffic. To remove it, run
**additional gateways** on other members: each one serves the same routes from the same config, so
any of them can take a visitor.

```mermaid
flowchart TB
    Visitor(["Visitors"]) --> LB{{"Load balancer, VIP<br/>or DNS round-robin<br/>= the cluster's public address"}}
    LB --> G1
    LB --> G2
    LB --> G3

    subgraph cluster["Remote swarm cluster · eu-west"]
        direction TB
        G1["node-1 · <b>gateway node</b><br/>Goma, orders certificates"]
        G2["node-2 · additional gateway<br/>Goma, no ACME"]
        G3["node-3 · additional gateway<br/>Goma, no ACME"]
        Overlay(["miabi-ingress · encrypted overlay"])
        A1["app replicas"]
        A2["app replicas"]
        G1 --- Overlay
        G2 --- Overlay
        G3 --- Overlay
        Overlay --- A1
        Overlay --- A2
    end

    CP["Miabi control plane"]
    G1 -. "GET /api/v1/providers/eu-west<br/>cluster gateway token" .-> CP
    G2 -.-> CP
    G3 -.-> CP
```

To add one, open a swarm member's page (not the gateway node), choose **Change connectivity** and set
it to **Edge gateway**. Miabi deploys a gateway there that polls the cluster's config with the shared
cluster token, joins the ingress overlay and reports on the cluster's page as an **additional
gateway**. Setting the node back to **Cluster gateway** removes it.

What an additional gateway does not do:

- **It orders no certificates.** Two gateways solving ACME HTTP-01 for the same hosts would fail
  whenever the CA reaches the other one, so only the gateway node runs ACME. An additional gateway
  serves valid TLS only for routes whose certificate it receives with the config:
  [managed DNS-01 certificates](/networking/tls-certificates#2-managed-wildcard--dns-01-certificates),
  [uploaded certificates](/networking/tls-certificates#3-uploaded-custom-certificates), and the
  cluster's external domain when it has a certificate provider. Use those for every host the cluster
  serves before sending traffic to more than one gateway.
- **It does not change DNS.** Records still point at the cluster's public address. Make that address a
  load balancer, a virtual IP (for example keepalived) or a hostname that resolves to every gateway,
  and set it under [Public address](#public-address).
- **It does not health-check.** Taking a failed gateway out of rotation is the load balancer's job.

The gateway node itself cannot become an additional gateway: move the gateway first. Additional
gateways exist only in remote swarm clusters; the default cluster is served by the control plane's
gateway.

## Locations

![A cluster's Overview tab: its location, capacity and external access](/img/screenshots/cluster-overview.png)

Workspaces see clusters as **locations**. When a workspace can use more than one, the create forms for
apps, databases, volumes, stacks and marketplace installs show a **Location** picker, and manifests use
[`placement.location`](/cicd/manifest-reference#locations). A new resource is created in the location it
names, else the workspace's **default location** (set by workspace owners and admins under
**Settings → General**), else the first location the workspace may use. Only platform admins can pin a
node.

Inside a location, a new resource goes to the online, uncordoned node with the least container memory
already placed on it. A service app is scheduled by Swarm, and a standalone cluster has one node.

From a cluster's page, administrators can:

- restrict it to **platform admins only**, which hides it from workspaces;
- **cordon** it, so nothing new lands there while running workloads stay;
- set its **external domain** for one-click app URLs (see [External access](#external-access));
- choose how service apps are reached by name (see [Service load balancing](#service-load-balancing)).

### Public address

Under **Networking & DNS**, set the **public address** DNS records for the cluster's routes point at: its
gateway, or a load balancer in front of it.

| Field | Record | Notes |
|---|---|---|
| IPv4 address | `A` | |
| IPv6 address | `AAAA` | A public (global unicast) address. Link-local `fe80::` and unique-local `fc00::/7` addresses are refused. |
| Hostname | `CNAME` | Used only when no IP is set. The zone apex cannot hold a `CNAME`, so an apex host gets no record. |

Set both IP families to serve visitors on either: each host then gets an `A` and an `AAAA` record. The
gateway must accept IPv6 connections on ports 80 and 443, which you can check from a host with IPv6:

```bash
curl -6 -sI http://[2001:db8::10]/
```

A remote cluster learns one address from the public IP its gateway node's agent connects from until you
set one. The other family is never guessed, because the gateway may not answer on it.

The page previews the records Miabi writes for a domain such as `example.com` before you save.

Private networks never span locations. Attaching a database, mounting a volume, joining a stack, or
referencing an app or database from a manifest across two locations is refused with a message naming
both. Across two nodes of one location it is allowed only when the cluster runs a swarm.

A resource stays in the location it was created in. To move an application later, together with its
volumes and databases, use a [location migration](/applications/moving-between-locations)
(Enterprise).

### External access

Each cluster has its own **external domain** for [one-click app URLs](/applications/exposing-your-app),
with an optional certificate provider, both set under **External access** on the cluster's page. Point `*.<domain>` at the
cluster's gateway; the dialog shows the address to use. An app's generated URL is `<label>.<domain>` under
the domain of the cluster it runs in, from the console and from a manifest's `externalAccess` alike, and a
cluster without a domain has external access off. Two clusters cannot share a domain.

Changing the domain moves every generated URL in the cluster to the new domain, after a confirmation that
says how many apps are affected; clearing it removes those URLs. Custom domains are untouched.

The default cluster's domain and provider can be pinned from the environment with
`MIABI_EXTERNAL_BASE_DOMAIN` and `MIABI_EXTERNAL_BASE_PROVIDER`, which the dialog then shows read-only. The
built-in registry is published as `registry.<domain>` under the default cluster's domain.

### Service load balancing

A service app is reached by its name, from the gateway and from other apps. With **Virtual IP**, the
default, the name resolves to one stable address that Docker balances across the replicas with the kernel's
IPVS. Some hosts cannot run IPVS inside Docker's network namespaces, most often nodes that are LXC containers,
for example on Proxmox. There the name still resolves but every connection is refused, so neither the gateway
nor other apps reach the service, although its tasks run fine.

On such a cluster, set **Service load balancing** to **DNS round-robin** in the cluster's **Edit** dialog.
The name then resolves to the replicas' own addresses. Running services switch in place, and later deploys use
the setting. A client that caches DNS keeps using the replica it resolved until its cache expires, so traffic
spreads less evenly than through a virtual IP. The [network check](#network-check) tests a virtual IP on one
node and tells you when to switch.

### Node pools

A pool groups nodes by hardware or tier, for example `pro` or `gpu`. Set a node's pool from the
**pool** chip on its detail page, or clear it to take the node out. Miabi mirrors the pool onto the
node's Swarm label `miabi.pool`, so service placement can use it.

Pools bind nothing on their own: [plan placement](/workspaces/plans-and-quotas#placement), an
Enterprise feature, gives them meaning. A plan that names a pool keeps its workspaces on that pool's
nodes, and a plan without one keeps them off every pooled node. Pools match by name in every location,
so `pro` in two locations is the same pool. A platform admin pinning a node bypasses the pool.

## Cluster networking

This is what makes cross-node work.

Outside cluster mode, a workspace's default network is a node-local **bridge** — recreated on each node with the same name and subnet, but as disconnected islands. In cluster mode it becomes a **Swarm overlay**: one network that spans every node, attachable, and encrypted.

Because every app and every database already joins the workspace's default network, that single change is what lets an app on one node resolve and reach a database on another, at its in-network address, with no published ports.

### Applying it to existing workspaces

Enabling cluster mode converts your workspaces automatically. But an install that was **already** in cluster mode when it upgraded never saw that transition, so its workspaces are still on node-local bridges — and cross-node connectivity silently does not work.

The default cluster's page will tell you:

> **N workspace networks are still node-local bridges.** Apps and databases in them can't reach each other across nodes.

Click **Apply cluster networking**. Miabi creates the overlay, moves every container onto it (carrying its DNS aliases across), and removes the bridge.

:::note
**Containers are not restarted.** Connections already open inside a workspace drop briefly while it switches over, and apps reconnect through. No connection string changes — they address a database by its alias, not by its network.
:::

Disabling cluster mode does the reverse **first**, before leaving the swarm: overlays exist only inside a swarm, so every workspace is moved back to a bridge or the disable is refused.

## Managed vs unmanaged nodes

A swarm node with no Miabi agent runs tasks perfectly well — Swarm ships them to it and never involves Miabi — but **Miabi has no Docker connection to it**. That node is *unmanaged*, and it is a real limitation:

| | Unmanaged node | Managed node (agent) |
|---|---|---|
| Runs tasks | ✅ | ✅ |
| **Logs** | ✅ (the manager aggregates them) | ✅ |
| **Uptime, status, placement** | ✅ | ✅ |
| **Metrics, CPU/memory stats** | ❌ | ✅ |
| **[Shell (exec), processes](/applications/shell-and-processes)** | ❌ | ✅ |
| **Housekeeping, disk usage** | ❌ | ✅ |

Metrics and exec have no manager-side equivalent in Docker — there is no `docker service stats`, and you cannot exec into a task from the manager. So an app scheduled on an unmanaged node shows no resource usage and offers no shell, and the node's disk fills with nobody watching.

### Manage cluster nodes

You do not have to SSH to each host. Swarm can carry the agent for you:

**Clusters → *a swarm cluster* → Manage cluster nodes** deploys the agent as a **global service** — one task on every node in the cluster, and on every node that **joins later**. Every node becomes managed, with no per-host step and no drift as the cluster grows.

Nodes that register this way appear in the Nodes list with a **`cluster`** badge: the swarm brought them in, an admin did not. Filter the Nodes list by cluster to see a cluster's nodes.

:::caution
This grants Miabi the **Docker socket** — root-equivalent — on every machine in the swarm, now and in future. That is the right default for machines you already administer, and a surprising one for a shared cluster. It is an explicit action, not something enabling cluster mode does silently.
:::

If your control plane uses a **self-signed or private-CA certificate**, the agents will fail to connect until you tell them about it — the *host* may trust your CA, but the agent *container* has its own certificate bundle. See [Node agent → Private certificate authorities](/nodes/agent#private-certificate-authorities).

## Running apps in a cluster

### Runtimes

An app runs as **containers** that Miabi places itself, or as a **Swarm service**. Both can have several replicas spread over the location's nodes; see [who runs the replicas](/applications/scaling-and-resources#who-runs-the-replicas) for how they differ.

New apps are containers, wherever they are created: the console, the CLI, [GitOps](/cicd/gitops), Terraform or a template. A service is always an explicit choice, in the console's **Runtime** field or with [`deployment.runtime: service`](/cicd/manifest-reference#application). Existing apps keep the runtime they have.

An app that holds node-local storage is a single container on that storage's node, so its data is never left behind.

### Placement

The two runtimes are placed by different things, and the console offers the control that actually decides:

- A **container** app is placed by **Miabi** in a [location](#locations). It can be pinned to one of its nodes; several replicas are spread over the nodes, and constraints apply to them too.
- A **service** app is placed by the **Swarm scheduler**. Pinning it to a node turns into a Swarm constraint at every deploy; for anything finer, set constraints in a manifest, for example `node.labels.disk==ssd`.

Volumes, databases and scheduled jobs can be pinned too. See [node placement](/nodes/node-placement).

### Availability: draining a node

Each node in the cluster table has an availability setting:

| | |
|---|---|
| **active** | The scheduler may place new tasks here |
| **pause** | Existing tasks keep running; no new ones are placed |
| **drain** | Existing tasks, and app replicas Miabi runs, are **moved off** this node |

**Drain is what makes a node safe to reboot.** Without it, Swarm keeps scheduling onto a host that is about to disappear.

**Drain** on a node's own page does the same for that node. For a container app, the replacement starts first and the old replica stops after it, so the app keeps its capacity. Single containers, databases and volumes stay on the node. **Uncordon** ends the drain.

To keep app replicas off a node without touching what runs there, for example on a machine kept for databases, click **takes replicas** on the node's page. It then reads **no replicas**.

:::note
Setting a node back to **active** does **not** move its tasks or replicas back. Neither Swarm nor Miabi rebalances on its own — they stay where they were rescheduled until a redeploy, a scale, or a drain of their new node moves them again. Drain a node for a reboot, bring it back, and your cluster is quietly lopsided with no indication why.
:::

## Diagnostics

### Network check

Cluster networking fails in a way that is almost impossible to read from the outside: the swarm forms, DNS resolves, and packets vanish. An app comes up, resolves its database to a plausible overlay IP, and hangs — which looks like a broken app, not a broken network.

**Run network check**, on a swarm cluster's page under **Clusters**, probes the real overlay between **every pair of nodes** in that cluster and separates the three failures that look identical from inside an app:

| Check | What it proves | Fix if it fails |
|---|---|---|
| **DNS** | Gossip is reaching the node | Open `7946/tcp+udp` |
| **TCP** | The data plane carries packets | Open `4789/udp` **and ESP** |
| **1400-byte payload** | No MTU black hole | The path between nodes is not 1500-clean |
| **Service virtual IP** | Docker can balance a service's virtual IP on the node | Set [service load balancing](#service-load-balancing) to DNS round-robin |

The payload check is the one nobody thinks to run, and the only one that catches an **MTU black hole** — where TLS handshakes succeed and every large response hangs forever.

Connectivity is tested in **both directions** for each pair, because a one-way firewall rule is common. A node with no Miabi agent cannot host a probe and is reported as unprobeable rather than silently omitted.

### What each node is running

Every node's page shows the **cluster tasks** the scheduler placed there — service, image, state, and any task error. This comes from the **manager**, not the node's Docker, so it works even for an offline or unmanaged node, which is exactly when the containers list is empty and you would otherwise conclude the node is idle.

The cluster table also shows each node's **capacity** (vCPU and memory) and **task count**, reported by the node over the swarm control plane — so it is known even for a node Miabi holds no Docker client for.

## What cluster mode gives you

- **Cross-node east-west.** Apps and databases reach each other by name across hosts, over an encrypted overlay, with no published ports.
- **Service deployments.** Replicas, rolling updates, and rescheduling.
- **Cluster ingress.** Public traffic reaches an app's tasks wherever the scheduler placed them, through the central gateway, with **no host ports published on the node**.
- **Images across the swarm.** Built images go to the [internal registry](/registry/overview) and their pull credentials are distributed to workers, so a Git-built app deploys and rolls back on any node.
- **Self-healing placement.** If a node goes away, the orchestrator reschedules eligible services onto healthy nodes.

:::note
Cluster mode improves placement and networking; it does **not** automatically move persistent data. A replicated service can share storage across nodes only via a **shared (RWX) volume** (NFS/CIFS, or a volume on a [shared storage class](/storage/storage-classes#shared-classes-and-failover)) or a host-path bind present on every node — see [Volumes](/storage/volumes). An app backed by node-local storage stays a single, node-pinned container.
:::

## When to use it

| Use cluster mode when… | Stay single-node when… |
|---|---|
| Apps must reach databases on other nodes | Everything a workspace needs fits on one host |
| You need replicas and rolling, cross-node updates | Plain containers per host are enough |
| You want automatic rescheduling on node failure | Simplicity matters more than orchestration |
| Your nodes can reach each other directly | Your nodes are behind NAT and cannot |

:::tip
Start single-node. Adopt cluster mode when you actually have multiple nodes that need to cooperate — you can enable it later without rebuilding your apps.
:::

:::note Overlays are IPv4
[IPv6](/networking/networks-and-subnets#ipv6) covers bridge networks — a single-node install and
each node's local networks. A cluster's overlays are not dual-stack yet, so cross-node traffic stays
IPv4 even with IPv6 switched on.
:::

## Related

- [Nodes overview](/nodes/overview)
- [Node agent](/nodes/agent)
- [Networks overview](/networking/networks-and-subnets)
- [Architecture](/architecture/overview)
