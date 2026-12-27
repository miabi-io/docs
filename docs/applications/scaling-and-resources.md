---
sidebar_position: 6
title: Scaling & Resources
description: Set CPU and memory limits, run multiple replicas, and understand scaling on single-node and multi-node deployments.
---

# Scaling & Resources

Miabi lets you size each application precisely — capping CPU and memory per container and running multiple replicas for capacity and resilience.

## Resource limits

Each application has per-app **resource limits** you set in its settings:

| Limit | What it controls |
|-------|------------------|
| **CPU** | The maximum CPU share each container may consume |
| **Memory** | The maximum memory each container may use before it's constrained |

If you leave a limit empty, the workspace's plan may fill it in with a default, or refuse the app
until both are set. See [App resource defaults](/workspaces/plans-and-quotas#app-resource-defaults).

Limits protect the host and your other apps from a single noisy service. Set them based on the app's real needs, and leave headroom for the brief overlap during [zero-downtime deploys](/applications/releases-and-rollbacks).

:::tip
Start conservative and watch real usage in [Monitoring](/operations/monitoring), then adjust. Over-allocating memory wastes capacity; under-allocating risks restarts under load.
:::

## GPUs

An app can also request **NVIDIA GPUs** for accelerated workloads (inference, training, transcoding).
GPU access is gated by the workspace's plan and by which devices a platform admin has enabled on the
node, so the GPU controls appear in an app's settings only when its plan allows them. See
[GPUs](/applications/gpus) for the full setup.

## Replicas

Increase the **replica count** to run several identical containers of your app at once. More replicas mean:

- **More throughput** — requests are spread across containers.
- **Higher availability** — if one container fails, others keep serving.

Set it on the app's **Overview** with the **−** and **+** buttons, when you create the app, with
`deployment.replicas` in a [manifest](/cicd/manifest-reference#application), or with
`POST /workspaces/{ws}/apps/{id}/scale`. Going from one container to several is a rolling deploy of the
image that already runs; after that, a new count is applied at once, without a deploy.

An app with several replicas:

- cannot publish a **host port**, because every replica would claim the same one. Use a
  [route](/routes/overview);
- can only mount volumes that every node reaches: a **shared (RWX) volume**. A node-local volume or a
  host path is refused;
- needs a plan that [allows replicas](/workspaces/plans-and-quotas#capability-gates), and its CPU and
  memory count once per replica.

### Who runs the replicas

The app's **runtime** decides it:

| | Container (default) | Swarm service |
|---|---|---|
| Placed and restarted by | Miabi | Docker Swarm |
| Needs a swarm | No. Without one, all replicas run on the app's node | Yes |
| Public traffic | The gateway sends each request to a healthy replica | Through the service's address |
| Traffic from other apps, by name or internal hostname | Docker DNS answers with every running stable replica, also one that fails its healthcheck | Only replicas that pass their healthcheck |
| GPUs | Yes | No |
| Canary | Yes, with canary replicas in proportion to the weight | Yes |
| While Miabi itself is down | Docker restarts a container that exits; a lost node is dealt with once Miabi is back | Swarm keeps replacing replicas |

`service` is always your explicit choice: no other setting turns an app into one.

### How Miabi runs container replicas

Miabi spreads the replicas over the nodes of the app's location, and skips nodes that are offline,
cordoned, draining or full. The **Replicas** table on the app's Overview shows each replica's node,
state, restarts and, when something is wrong, the reason. From there you can open one replica's logs or
shell.

![The Overview tab of an app with three container replicas, one on each node of its location](/img/screenshots/scaling.png)

- **A replica that exits or fails its healthcheck** is restarted, with a growing pause between attempts
  (10 seconds to 5 minutes). After three failed attempts it is started on another node.
- **A node that stops answering** keeps its replicas for two minutes, so a reboot moves nothing. Then
  they are started on other nodes, when any has room. When the node returns, its old containers are
  removed.
- **A deploy** is rolling: new replicas start and become healthy before old ones stop, one at a time or
  as many as `deployment.update.parallelism` says. If a new replica fails, the deploy stops, the new
  replicas are removed and the previous release is brought back to its full count.

A replica started this way uses the app's current settings. If you changed a variable and have not
redeployed yet, a replaced replica already has the new value.

### Changing an app's runtime

An existing app can move between the two runtimes from **App → Settings → Runtime**, or with
`POST /workspaces/{ws}/apps/{id}/runtime` (`{"runtime": "service", "replicas": 3}`; leave `replicas` out to keep the count). The console runs a
**dry run** first (`"dry_run": true` in the API) and lists what would stop the switch and what it changes:

- **Blocked** when the target is a service and cluster mode is off, the plan doesn't allow it, or the
  app has a GPU, devices or a privileged host mount; when the target is several containers and the app
  publishes a host port or mounts a node-local volume; when a canary is in progress; and when the app is
  managed by a manifest (GitOps or `miabi apply`), whose next sync would undo the switch. Change
  `deployment.runtime` in the manifest instead.
- **Warned** when published host ports stop being
  bound by a service, and when a node-local volume keeps a single-replica service on its node.

A deployed app is redeployed to switch. The handover is **rolling**: the new runtime starts, the route
moves to it, then the old container or service is removed. If the app mounts a node-local volume, the
switch uses **recreate** instead, so the two runtimes never hold the volume at once, and the app stops
briefly. If a rolling switch fails, the app stays on its previous runtime, which kept serving. An app
that was never deployed only has its runtime saved. The settings update (`PATCH /apps/{id}`) refuses a
runtime change with `409` and points to this endpoint.

## Single-node vs. multi-node

How replicas are placed depends on your deployment:

- **Single node** — all replicas run on the one host. You scale up to use that machine's capacity; total CPU and memory are bounded by the server.
- **Multi-node** — in a location that runs a swarm, replicas are spread across nodes, giving you more total capacity and tolerance to a whole node failing.

Miabi keeps the `Server`/node model from the start, so an app you scale today on a single host can spread across nodes later with no rework. See [Nodes overview](/nodes/overview) for how multi-node placement works.

:::note
Stateful workloads need care when scaling. Replicas can only share storage that every node can reach:
a **shared (RWX) volume** (NFS/CIFS). A node-local volume is refused above one replica, whatever the
runtime. See [Volumes](/storage/volumes).
:::

## Applying changes

Changes to limits apply on the next deploy, rolled out with zero-downtime switching. A new replica count applies at once. Watch the effect afterward in [Monitoring](/operations/monitoring).
