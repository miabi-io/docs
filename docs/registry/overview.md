---
sidebar_position: 1
title: Container Registry
description: Push and pull your own Docker images with the built-in, multi-tenant registry — docker login, image namespacing, and managing repositories.
---

# Container Registry

Miabi ships a **first-party, multi-tenant Docker registry** so your team can push and pull its own images without a third-party registry account. Pushed images deploy like any other [image-source application](/docs/applications/deploy-from-image), and built images can be distributed across nodes (see [Image distribution](#image-distribution)).

The registry is **off by default**. A platform admin enables it from **Admin → Container Registry** (see [Administration](/docs/registry/administration)).

![The built-in container registry listing a workspace's images](/img/screenshots/registry.png)

## How it works

The registry runs as a managed container behind [Goma Gateway](/docs/networking/routing-and-middlewares), which terminates TLS and authenticates every request against Miabi — so the registry reuses your existing **API tokens** and workspace permissions. There is no separate registry account to manage.

```
docker login / push / pull
        │  Authorization: Basic <name>:<api-token>
        ▼
 Goma Gateway (registry.<domain>, TLS)  ──►  authorize against Miabi
        │                                     (token + workspace permissions)
        ▼
 registry container  ──►  storage:  local volume  or  S3 / MinIO
```

## Logging in

Authenticate with **Docker Basic auth**: the username is your **workspace name** (or your **username**), and the password is a Miabi **[API token](/docs/security/api-tokens)**.

```bash
docker login registry.example.com -u acme -p mb_xxx          # acme = workspace name
# …or with your own username (any workspace you're a member of):
docker login registry.example.com -u jane -p mb_xxx
```

The token needs registry access: a [**Container registry** level](/docs/security/api-tokens#registry-only-keys)
(**Pull**, **Pull and push**, or **Pull, push and delete**) or a general scope that carries it (**Read** pulls,
**Deploy** pushes, **Write** deletes). Pushing includes pulling: docker checks what the registry already has
before it uploads.

- A **workspace-scoped token** can only act on that one workspace.
- An **account-wide token** can act on any workspace you're a **member** of, gated by your role (any member may pull; **developer and above** may push).

The **Developers → Container Registry** page shows a ready-to-copy snippet pre-filled with the registry host and your workspace name.

## Tagging & pushing

Images are namespaced by workspace: `registry.<domain>/<workspace-name>/<image>:<tag>`.

```bash
docker tag myapp registry.example.com/miabi/guestbook:3.4.0
docker push registry.example.com/miabi/guestbook:3.4.0
```

You can then deploy `registry.example.com/miabi/guestbook:3.4.0` as an [image-source app](/docs/applications/deploy-from-image).

Miabi's **own** Git-source and pipeline builds push here automatically, named after the app and
stored under the workspace's immutable id: `registry.<domain>/ws_<workspace-id>/<app-name>:<deployment-id>`,
plus a `:v<release-version>` tag once the deployment succeeds. The same image is also visible under
your workspace name.

:::note Rename-safe by design
Images are **stored** under your workspace's immutable id while you **address** them by the workspace name. Renaming a workspace changes the URL you push/pull with (like renaming a GitHub org) but never orphans already-pushed images.
:::

## Tenant isolation

A token can only push or pull within its own workspace's namespace. A token for workspace **A** cannot read or write under workspace **B** (`403`), and a read-only token cannot push. The raw registry catalog is not exposed to tenants — your repositories are listed through Miabi instead.

## Browsing & storage used

The **Developers → Container Registry** page lists your repositories and their tags, with:

- **Storage used** by the workspace, against the quota if there is one, and where that quota comes from: the
  workspace's plan, a quota set for the workspace, or the platform's. Layers shared between images and
  repositories count once.
- A **size** per repository; its tooltip says how much deleting the repository would free.

At 90% of the quota, workspace admins get an **Approaching quota** alert. Past the quota, pushes are refused, and
pipelines and Git deploys fail before they build rather than after. A plan can also leave registry pushes out
entirely; images already in the registry can still be pulled.

The quota is checked when a push starts, against usage counted at most a few minutes earlier, so one push can
take a workspace past it. The next one is refused.

Near or over the quota, workspace admins see **Free space**. It previews what the platform's
[retention rule](/docs/registry/administration#retention-policy) would delete in this workspace, then deletes it
on confirmation. It runs even if the workspace opted out of the nightly policy, and it needs tag deletion enabled.

Space from deleted tags is reclaimed at the next nightly [garbage collection](/docs/registry/administration#garbage-collection),
so the usage figure drops at once but the disk only then.

## Deleting tags

Members with the **developer** role or higher can delete tags. An API key needs **Pull, push and delete**, or
**Write**: a push-only key can't delete, through the API or the registry itself. Deletion must be enabled by the platform
admin, see [Administration → Garbage collection](/docs/registry/administration#garbage-collection).

**A registry deletes images, not tags.** Every tag pointing at the same image goes with it: deleting `v1.4.2`
also removes `latest` if both point at that image. The tag list marks such tags (*Same image as …*), and every
delete shows a preview first, naming the tags that go too and the space freed.

- **Several at once:** tick the tags and choose **Delete selected**. Each tag reports its own outcome, so one
  in-use tag doesn't stop the rest.
- **By rule:** **Select by rule…** ticks the tags of images outside the newest *N*, or older than *N* days. Age
  comes from Miabi's build record, else the image's creation time. Images with no known age are never picked.
- **A whole repository:** workspace **admins** can delete a repository from its Overview tab, after typing its
  name. It is refused if any of its images is in use.

Images used by a running deployment or a pinned release can't be deleted, whether the release names the image by
digest or by tag.

The same operations are in the CLI, as `miabi registry` (see [CLI → Container registry](/docs/cicd/cli#container-registry)),
and in the API: `POST …/registry/repository/tags/delete` (with `dry_run`),
`POST …/registry/repository/tags/select`, `DELETE …/registry/repository?name=` and `GET …/registry/usage`.

## Automatic cleanup

When the platform admin turns on the [retention policy](/docs/registry/administration#retention-policy), old
images are deleted nightly, keeping the newest ones in each repository. The Registry page says what the policy
keeps. Workspace admins can choose to **follow the platform**, **keep more images**, or **never clean this
workspace**.

## Image distribution

When the registry is enabled and image distribution is configured, a successful **Git build** is pushed to the registry and recorded on the release. This lets **any node** pull the built image, so deploys and **rollbacks of Git-built apps work across a multi-node cluster** — not just on the node that built them. See [Administration → Multi-node image distribution](/docs/registry/administration#multi-node-image-distribution).

## Next steps

- [Registry administration](/docs/registry/administration) — enable it, choose storage, set quotas, run GC, and configure multi-node distribution.
- [Deploy from an image](/docs/applications/deploy-from-image) — run an image you pushed.
- [API tokens](/docs/security/api-tokens) — the credential `docker login` uses.
