---
sidebar_position: 12
title: Image Signatures
description: Verify that a Miabi image was built and published by the Miabi release pipeline, with cosign.
---

# Image Signatures

Every Miabi image is signed with [cosign](https://docs.sigstore.dev/cosign/) when it is published.
Before you run an image, you can check that it was built by Miabi's own release workflow and has not
been changed since.

Miabi signs **keylessly** through [Sigstore](https://www.sigstore.dev/), so there is no public key to
download. Each signature records the GitHub Actions workflow that built the image, and the signing
event is logged in the public [Rekor](https://docs.sigstore.dev/logging/overview/) transparency log.

## Signed images

| Image | Built by |
|-------|----------|
| `miabi/miabi` (including `-rootless` and `nightly` tags) | `miabi-io/miabi` |
| `miabi/agent`, `ghcr.io/miabi-io/agent` | `miabi-io/agent` |
| `miabi/runner`, `ghcr.io/miabi-io/runner` | `miabi-io/runner` |
| `miabi/cli`, `ghcr.io/miabi-io/cli` | `miabi-io/cli` |
| `miabi/hostd`, `ghcr.io/miabi-io/hostd` | `miabi-io/hostd` |
| `miabi/pack`, `ghcr.io/miabi-io/pack` | `miabi-io/pack` |
| `miabi/sync`, `ghcr.io/miabi-io/sync` | `miabi-io/sync` |
| `miabi/marketplace`, `ghcr.io/miabi-io/marketplace` | `miabi-io/marketplace` |
| `miabi/guestbook`, `ghcr.io/miabi-io/guestbook` | `miabi-io/guestbook` |
| `ghcr.io/miabi-io/examples/*` | `miabi-io/examples` |

The gateway image, `jkaninda/goma-gateway`, is signed the same way by its own repository,
`jkaninda/goma-gateway`.

## Verify an image

Install cosign, then check the image against the repository that built it:

```bash
cosign verify miabi/miabi:1.10.35 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/miabi-io/miabi/\.github/workflows/release\.yml@refs/tags/v'
```

cosign prints the verified signature and exits with `0`. If the image is unsigned, was signed by
another workflow or was changed after signing, it exits with an error.

To verify another image, change the image name and the repository in the identity. For example,
for the node agent:

```bash
cosign verify miabi/agent:0.6.3 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/miabi-io/agent/\.github/workflows/release\.yml@refs/tags/v'
```

Nightly images are built by `nightly.yml` from the `nightly` branch, so they need their own identity:

```bash
cosign verify miabi/miabi:nightly \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity 'https://github.com/miabi-io/miabi/.github/workflows/nightly.yml@refs/heads/nightly'
```

:::tip Verify by digest
A tag such as `latest` can move. To check exactly what you deploy, verify and pull by digest
(`miabi/miabi@sha256:…`). A signature covers the digest, so it applies to every tag that points to
it.
:::

:::note
Only images published after signing was introduced carry a signature. Older tags fail verification.
:::
