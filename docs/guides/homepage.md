---
sidebar_position: 1
title: Workspace dashboard with Homepage
sidebar_label: Dashboard with Homepage
description: Put a live dashboard of one Miabi workspace on a big screen or a bookmark, with Homepage, a read-only API key and a built-in login.
---

# Workspace dashboard with Homepage

[Homepage](https://gethomepage.dev) is an open-source dashboard for self-hosted services. This guide
sets it up to show one Miabi workspace at a glance: app status, recent deployments, traffic, usage
against the plan, databases and volumes. It reads the Miabi API with a read-only key, so it can't change
anything. Install it in one click from the [marketplace](/marketplace/overview), or from a
[manifest](/cicd/manifest-reference) you keep in Git.

**Good for:** a wall screen for the team, or a quick look at a workspace without opening the console.

![A Homepage dashboard of a Miabi workspace: usage and quota, traffic over the last 24 hours, app status, recent deployments and events](/img/screenshots/homepage-dashboard.jpg)

## Requirements

- **Miabi 1.10.40 or later.**
- **For the marketplace install, a [verified domain](/networking/domains#verifying-ownership)** in the
  workspace, with a hostname on it that points to your server, such as `home.example.com`.
- **For the manifest, the [CLI](/cicd/cli)**, signed in to your workspace.

## 1. Create a read-only API key

Open **Developers → API Keys**, click **New API key** and choose:

- **Workspace access:** the workspace to show.
- **Scopes:** only **Read**.

Copy the key, then save it as a [secret](/secrets/overview) named `homepage-miabi-key` in the same
workspace. With the CLI, paste it, press Enter, then Ctrl-D:

```bash
miabi secrets set homepage-miabi-key --from-file -
```

## 2. Install it

### From the marketplace

Open **Marketplace**, choose **Homepage** and fill in:

| Field | Value |
|---|---|
| **Domain** | The hostname for the dashboard, without `https://` |
| **Password** | Leave blank to generate one |
| **Miabi API key** | The `homepage-miabi-key` secret |
| **Miabi console URL** | Your console's address, without a trailing slash |

Click **Install**. Miabi creates the app, its configuration and the route. The dashboard shows the
workspace you install it in.

Open the hostname and sign in with the password; there is no username. A generated password is in the
app's `HOMEPAGE_AUTH_PASSWORD` variable.

### From a manifest

The [miabi-homepage](https://github.com/miabi-io/miabi-homepage) project has the same dashboard as a
manifest. First create a login password, which is printed once, and a key that signs login sessions:

```bash
openssl rand -base64 24 | tee /dev/tty | miabi secrets set homepage-password --from-file -
openssl rand -base64 32 | miabi secrets set homepage-auth-secret --from-file -
```

Download the manifest:

```bash
curl -fsSLO https://raw.githubusercontent.com/miabi-io/miabi-homepage/main/miabi.yaml
```

Replace the two values marked `CHANGE-ME`:

| Value | Set it to |
|---|---|
| `HOMEPAGE_VAR_MIABI_URL` | Your console's address, without a trailing slash |
| `HOMEPAGE_VAR_MIABI_WORKSPACE` | The workspace's name handle, such as `acme-prod` |

Then turn on the login. Add these lines under `env` in the `Application`, if they aren't there:

```yaml
    HOMEPAGE_AUTH_ENABLED: "true"
    HOMEPAGE_AUTH_PASSWORD: "{{ .secrets.homepage-password }}"
    HOMEPAGE_AUTH_SECRET: "{{ .secrets.homepage-auth-secret }}"
    HOMEPAGE_EXTERNAL_URL: "{{ .applications.homepage.public_url }}"
```

Preview the changes, then apply them:

```bash
miabi apply -f miabi.yaml --dry-run
miabi apply -f miabi.yaml
```

The dashboard is served at the app's [external access](/applications/exposing-your-app) address. Open it
and sign in with the password.

:::warning Keep the login on
Without it, anyone who finds the address can see your app names, events, traffic and databases. Open the
dashboard in a private window to check that it asks for the password.
:::

## Sign in with your identity provider

Homepage can use OpenID Connect instead of the password. Register an application with your provider,
using the callback URL `https://home.example.com/api/auth/callback/homepage-oidc`, then set these
variables on the app and redeploy:

| Variable | Value |
|---|---|
| `HOMEPAGE_OIDC_ISSUER` | The provider's issuer URL |
| `HOMEPAGE_OIDC_CLIENT_ID` | The client ID |
| `HOMEPAGE_OIDC_CLIENT_SECRET` | The client secret, stored as a [secret](/secrets/overview) |

Everyone your provider lets use this client can see the dashboard, so limit who that is on the
provider's side.

## Limit password attempts

Homepage doesn't limit failed sign-ins. Use a long, generated password, and on a public address add a
[rate limit](/middlewares/rate-limit) to the route.

## Change the look

The project has six looks, including a light one and a high-contrast one for wall screens. See
[Looks](https://github.com/miabi-io/miabi-homepage#looks) for pictures. How to switch depends on how you
installed it:

- **Marketplace:** replace `custom.css` and `background.svg` in the app's `dashboard` config with the
  files from the look's folder, then redeploy.
- **Manifest:** apply the look's manifest, as the project's README describes.

To change the tiles, edit `services.yaml` in the same way. See the
[Homepage documentation](https://gethomepage.dev/configs/).

## Troubleshooting

| Problem | Likely cause |
|---|---|
| The tiles show API errors | The key is wrong, revoked or bound to another workspace, or the console address or workspace name is wrong |
| **Host validation failed** in the app's logs | You opened the dashboard on another hostname. Add it to `HOMEPAGE_ALLOWED_HOSTS` and keep `localhost`, which the health check uses |
| Sign-in doesn't work | `HOMEPAGE_EXTERNAL_URL` is not the address you open, including `https://` |
| The route is **offline**, or the hostname returns 404 | The domain is not verified |

## Remove it

Uninstall the template from **Marketplace → Installed**, or delete what the manifest created:

```bash
miabi delete -f miabi.yaml
```

Then delete the secrets, and revoke the key under **Developers → API Keys**.

## Related

- [API tokens](/security/api-tokens) — scopes, expiry and allowed IPs.
- [Using templates](/marketplace/using-templates) — install, upgrade and uninstall.
- [Exposing an application](/applications/exposing-your-app) — routes, generated URLs and host ports.
