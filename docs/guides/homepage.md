---
sidebar_position: 1
title: Workspace dashboard with Homepage
sidebar_label: Dashboard with Homepage
description: Put a live dashboard of one Miabi workspace on a big screen or a bookmark, with Homepage, a read-only API key and a login at the gateway.
---

# Workspace dashboard with Homepage

[Homepage](https://gethomepage.dev) is an open-source dashboard for self-hosted services. The
[miabi-homepage](https://github.com/miabi-io/miabi-homepage) project sets it up to show one Miabi
workspace at a glance: app status, recent deployments, traffic, usage against the plan, databases and
volumes. It reads the Miabi API with a read-only key, so it can't change anything.

**Good for:** a wall screen for the team, or a quick look at a workspace without opening the console.

![A Homepage dashboard of a Miabi workspace: usage and quota, traffic over the last 24 hours, app status, recent deployments and events](/img/screenshots/homepage-dashboard.jpg)

## Requirements

- **Miabi 1.10.40 or later**, and the [CLI](/cicd/cli) signed in to your workspace.
- **A [verified domain](/networking/domains#verifying-ownership)** in the workspace, with a hostname on it
  that points to your server, such as `home.example.com`.

## 1. Create a read-only API key

Open **Developers → API Keys**, click **New API key** and choose:

- **Workspace access:** the workspace to show.
- **Scopes:** only **Read**.

Copy the key, then save it as a [secret](/secrets/overview). Paste it, press Enter, then Ctrl-D:

```bash
miabi secrets set homepage-miabi-key --from-file -
```

## 2. Choose a login password

Homepage has no login of its own, so the gateway asks for one. This creates a password, prints it once
and saves it as a secret:

```bash
openssl rand -base64 24 | tee /dev/tty | miabi secrets set homepage-password --from-file -
```

## 3. Deploy it

Download the manifest:

```bash
curl -fsSLO https://raw.githubusercontent.com/miabi-io/miabi-homepage/main/miabi.yaml
```

Replace the three values marked `CHANGE-ME`:

| Value | Set it to |
|---|---|
| `HOMEPAGE_VAR_MIABI_URL` | Your console's address, without a trailing slash |
| `HOMEPAGE_VAR_MIABI_WORKSPACE` | The workspace's name handle, such as `acme-prod` |
| `hosts` in the `Route` | The hostname for the dashboard |

Preview the changes, then apply them:

```bash
miabi apply -f miabi.yaml --dry-run
miabi apply -f miabi.yaml
```

Open the hostname and sign in as `homepage` with the password from step 2.

:::warning Keep the login
Without it, anyone who finds the address can see your app names, events, traffic and databases. Keep the
`homepage-auth` middleware on every route to this app, and don't turn on
[external access](/applications/exposing-your-app) for it: that address would skip the login.
:::

To sign in with your identity provider instead, change the middleware to
[OpenID Connect](/middlewares/oidc).

## Change the look

The project has six looks, including a light one and a high-contrast one for wall screens. See
[Looks](https://github.com/miabi-io/miabi-homepage#looks) for pictures and how to switch. The project's
README also covers changing the tiles and running it with Docker Compose.

## Troubleshooting

| Problem | Likely cause |
|---|---|
| The tiles show API errors | The key is wrong, revoked or bound to another workspace, or the console address or workspace name is wrong |
| The tiles fail with a certificate error | The console uses a private CA. See the project's README for `NODE_EXTRA_CA_CERTS` |
| The route is **offline**, or the hostname returns 404 | The domain is not verified |

## Remove it

```bash
miabi delete -f miabi.yaml
```

Then delete the two secrets, and revoke the key under **Developers → API Keys**.

## Related

- [API tokens](/security/api-tokens) — scopes, expiry and allowed IPs.
- [Basic authentication](/middlewares/basic-auth) — the middleware behind the login.
- [Exposing an application](/applications/exposing-your-app) — routes, generated URLs and host ports.
