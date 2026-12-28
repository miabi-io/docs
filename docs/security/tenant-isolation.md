---
sidebar_position: 7.5
title: Tenant Isolation
description: Stop apps from different workspaces reaching each other over the networks they share with the gateway, and keep containers away from the cloud metadata service.
---

# Tenant Isolation

Every app with a route shares a network with the gateway, and so with every other routed app on the same
node, whatever workspace it belongs to. Without isolation, one app can connect straight to another and skip
the gateway, along with the authentication, rate limits and other [middlewares](/middlewares/overview) on its
route.

**Tenant isolation** closes that path: on those shared networks, only the gateway can open a connection to an
app. It is **off by default**. A platform admin turns it on for a whole cluster or for a single node.

![The Security tab of a cluster, with tenant isolation applied on every node](/img/screenshots/cluster-security.png)

## What changes for apps

| Connection | With isolation on |
|---|---|
| Visitor → gateway → app | Works |
| App → another app's public URL | Works; it goes through the gateway |
| App → app or database over their [workspace network](/networking/workspace-networks) | Works; workspace networks are not filtered |
| App → the internet | Works |
| App → another app over the shared network | **Blocked** |

Isolation covers `miabi-proxy` on every node and, in a [swarm cluster](/nodes/cluster-mode), the
`miabi-ingress` overlay. See [Networks overview](/networking/networks-and-subnets) for what each one carries.

## Before you turn it on

- **Each node needs `nft` and the `docker` command on the host.** Without them the node shows **On, not
  applied** and nothing is filtered.
- **Routed apps can't hold `NET_RAW` or `NET_ADMIN`.** Either
  [capability](/applications/capabilities-and-devices) lets a container pose as another one and take its
  traffic. Remove it, or put the app behind another routed app. Apps in the system workspace are exempt.
- **Older databases may still use the shared network.** A database that is reached over `miabi-proxy` has to
  move to its workspace network first, or its apps would lose it.
- **Open connections may drop once.** A connection that is already open when the rules load can be cut and has
  to reconnect. Pick a quiet moment on a busy cluster.

You don't have to look for these workloads yourself: Miabi lists the ones that are in the way.

:::warning The helper is privileged
Each isolated node runs a small container, `mb-proxy-guard`, that loads the firewall rules on the host. It
needs enough access to be treated as root on the node.
:::

## Turning it on for a cluster

1. Open **Clusters** in the admin area and choose the cluster.
2. Open the **Security** tab.
3. Under **Tenant isolation**, click **Turn on for all nodes** and confirm.

This is a standing rule for the cluster. Nodes that join later are isolated too, and a single node can't be
turned off on its own.

If something is in the way on a node, that node stays **Pending** and the tab names the workload. The other
nodes are isolated right away. Once the workload is changed, the pending node follows by itself, usually within
ten minutes.

![A node that stays pending because a routed app holds NET_ADMIN](/img/screenshots/tenant-isolation-pending.png)

### One node at a time

To try it on one node first, use **Turn on** next to the node in the same tab, or on the node's own page. Here,
a workload in the way means isolation is refused, with the list of what to change.

:::caution In a swarm, isolate every node
The nodes of a swarm share one ingress network, and each node filters what its own apps send. Apps on a node
without isolation can still reach apps on the isolated ones. The Security tab warns you while only some nodes
are on.
:::

### With the API

Use an [API key](/security/api-tokens) of a platform admin with the **Admin** scope:

```bash
# A whole cluster
curl -fsS -X PUT "$MIABI_SERVER/api/v1/admin/clusters/1/proxy-isolation" \
  -H "Authorization: Bearer $MIABI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"enabled": true}'

# A single node
curl -fsS -X PUT "$MIABI_SERVER/api/v1/admin/nodes/2/proxy-isolation" \
  -H "Authorization: Bearer $MIABI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"enabled": true}'
```

A `GET` on the same paths returns the status. A single node that has a workload in the way answers `409` with
the code `PROXY_ISOLATION_BLOCKED`.

## Reading the status

| Status | Meaning |
|---|---|
| **On** | The rules are loaded and in effect |
| **Pending** | The cluster is isolated, but this node is not yet; the reason is listed when a workload is in the way |
| **Waiting for a gateway** | The node should run a gateway and none has been found, so nothing is filtered yet |
| **On, not applied** | It is switched on but not working; the reason is shown under the status |
| **Off** | Not isolated |

**Blocked packets** counts what was dropped since the rules were last loaded. A few after switching on are
normal. If the number keeps growing, an app is still trying to reach another one directly.

Platform admins get an [alert](/operations/alerts) when a node has been switched on without taking effect for
about 15 minutes. It clears by itself once isolation applies.

The rules stay in place if Miabi or the helper stops, and the gateway can be restarted or replaced without
turning isolation off.

## Troubleshooting

**An app can no longer reach another app.** It was using the shared network. If both apps are in the same
workspace, use the app's internal name on the [workspace network](/networking/workspace-networks). Otherwise use the other app's public URL.

**`ROUTED_APP_CAPABILITY` when deploying, adding a route or granting a capability.** The app would have both a
route and `NET_RAW` or `NET_ADMIN` where isolation is on. Remove one or the other.

**On, not applied: "nft is not installed on the host".** Install the `nftables` package on the node. The status
updates within about a minute.

**A backup to an object store that runs as an app on Miabi fails.** The upload used the shared network. Point the
backup at the store's public URL.

## Turning it off

Click **Turn off** in the Security tab. This removes the helper and its rules from every node of the cluster,
including nodes you had turned on one by one. An offline node is cleaned up when it reconnects.

Turn isolation off **before** going back to a Miabi version that doesn't have it. An older version doesn't know
about the helper or its rules and would leave both in place.

## Cloud metadata protection

Most cloud providers run a metadata service that a server can query at `169.254.169.254`. It can hand out the
**server's own credentials**, and by default a container can reach it as well.

**Cloud metadata protection**, in the same Security tab, blocks containers on every node of the cluster from
reaching it. It covers the common addresses, including those of AWS, Azure and Alibaba Cloud, and DNS keeps working.
Turn it on for nodes hosted at a cloud provider. It is off by default and needs `nft` on each node.

:::caution
Apps that rely on the server's cloud identity, such as an AWS instance role, lose it. Give them their own
credentials first.
:::

To decide for every cluster at once, set [`MIABI_METADATA_GUARD`](/getting-started/configuration) to `true` or
`false`. While it is set, the switch is hidden in the console. Leave it unset to choose per cluster.
