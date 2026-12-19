---
sidebar_position: 2
title: Licensing
description: How to unlock Miabi Enterprise — contact sales for a signed, offline license key.
---

# Licensing

Miabi Enterprise is unlocked by a **signed license key**. The key is verified **offline**, with **no phone-home** — your instance never contacts a licensing server to validate or renew. The anonymous [installation statistics](/docs/operations/telemetry) are separate, and can be turned off.

![License activation](/img/screenshots/license.png)

## Getting a license

To unlock Enterprise features, contact **[sales@miabi.io](mailto:sales@miabi.io)**.

1. As a platform admin, open **Admin → License** in the web console and copy your **Install ID**.
2. Email **[sales@miabi.io](mailto:sales@miabi.io)** with that Install ID to obtain a license key.
3. Install the key on the same **Admin → License** screen. Enterprise features unlock immediately — no restart or network call required, and the console reflects your active edition.

:::tip
Keep your license key somewhere safe alongside your other operational secrets. You'll need it again if you rebuild or migrate the instance.
:::

### Installing from a file

For an install described as code, hand Miabi the license instead of pasting it:

- `--license-file PATH` on the [install script](/docs/getting-started/installation#configuring-the-control-plane-at-install-time)
  or on `miabi system setup` / `miabi system upgrade`. It stores the token in the
  [install manifest](/docs/administration/install-manifest) as `spec.license.token`.
- `MIABI_LICENSE` with the token itself, or `MIABI_LICENSE_FILE` with a path, on a Compose install.

Either is only read when the database holds no license, so a key installed from **Admin → License**
takes precedence. The token wins when both are set.

## What a license is bound to

A license can name the deployment it belongs to, and every binding it carries must match:

| Binding | Matches |
|---|---|
| **Install ID** | This instance's Install ID exactly. It is generated once, stored in the database, and survives restarts and upgrades. |
| **URL** | The hostname of the instance's configured web URL. At install, the host you are installing through also counts. Scheme, port and path are ignored. |
| **Billing console** | The billing console the instance is [connected to](/docs/administration/miabi-console). One such license can serve every instance that console manages. |

An instance with a console-bound license that is not connected to a console yet unlocks only the
Billing API, so it can connect; the rest of the license applies as soon as it is connected to the
console the license names. Connected to a different console, the license grants nothing.

A key bound to a different instance is refused at install. If a binding stops matching later — a
database restored onto a new instance, say — the license stays installed but grants **no**
features, and the License screen names the binding that failed.

## License states

| State | What it means |
|---|---|
| **Valid** | Within its term. Everything it grants works. |
| **Grace** | Past its expiry date, within the grace days the license carries. Everything still works, and admins see a warning. |
| **Degraded** | Past the grace period, or more than 30 days over the [node allowance](#limits). Enterprise features **keep running** but become read-only: existing configuration is served, and nothing licensed can be created or changed. |
| **None** | No license, or one that fails verification. The instance runs as Community. |

Removing the license from **Admin → License** returns the instance to Community.

## Limits

Nodes, storage classes and platform-shared runners are unlimited in Community. Besides feature flags,
a license can carry two limits:

| Limit | Effect | Community |
|---|---|---|
| **Plans** | Creating a plan beyond the cap is refused. | 3 |
| **Nodes** | A soft allowance. Going over never blocks a node or a workload: admins see a warning, and after 30 days over, Enterprise features become read-only until the install is back within it. | Unlimited |

Where a license sets no limit, it is uncapped. The License screen shows current usage against both.

The nodes that count are those able to take work: online, not cordoned, and active in their swarm.
The control-plane host never counts, and neither do build runners. Draining or removing nodes, or
installing a license with more nodes, restores full access within a minute. A node cap carried by an
older license is ignored.

## Where to go next

- [Community vs Enterprise](/docs/editions/community-vs-enterprise) — what each edition includes.
- [Platform Admin](/docs/administration/platform-admin) — the account that activates the license.
