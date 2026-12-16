---
sidebar_position: 1
title: Contributing
description: How to set up a development environment and contribute to Miabi
---

# Contributing

Contributions to Miabi are welcome: bug reports, fixes, documentation, translations and features.
This page explains how to get a development environment running and what a pull request needs.

## Before You Start

### Issue-first policy

Open an [issue](https://github.com/miabi-io/miabi/issues) before starting anything beyond a small
fix, so the change can be discussed before you spend time on it. Pull requests for features that
were not discussed first may be declined. Typo fixes and small, obvious bug fixes can go straight to
a pull request.

Search the [existing issues](https://github.com/miabi-io/miabi/issues) and
[discussions](https://github.com/miabi-io/miabi/discussions) first. If your problem or idea is
already there, add your details or a 👍 to it rather than opening a duplicate.

### Questions and ideas

Ask questions, share what you have built and discuss ideas in
[GitHub Discussions](https://github.com/miabi-io/miabi/discussions). It is also the right place to
check whether a feature is already planned.

### Security reporting

Do **not** report security vulnerabilities in public issues or discussions. Report them privately
through [GitHub](https://github.com/miabi-io/miabi/security/advisories/new) or by email to
[security@miabi.io](mailto:security@miabi.io), as described in
[SECURITY.md](https://github.com/miabi-io/miabi/blob/main/SECURITY.md).

## Reporting Bugs and Requesting Features

### Report bugs

[Open a bug report](https://github.com/miabi-io/miabi/issues/new?template=bug_report.yml) and
include:

- the Miabi version, shown in the web console;
- how you installed it (install script, Docker Compose, existing server) and the host OS;
- the steps to reproduce, what you expected, and what happened instead;
- the output of `sudo miabi system status`, relevant container logs (`docker logs`) and screenshots.

Remove secrets, tokens and private hostnames from logs before you paste them.

### Request features

[Open a feature request](https://github.com/miabi-io/miabi/issues/new?template=feature_request.yml)
that describes the problem you are trying to solve, not only the solution you have in mind. Knowing
the use case lets us find the design that fits Miabi best.

## Development Setup

### Requirements

- [Go](https://go.dev/), the version named in `go.mod`
- [Node.js](https://nodejs.org/) 24 and npm, for the web console
- [Docker](https://www.docker.com/), with a reachable socket
- [golangci-lint](https://golangci-lint.run/)
- `make`

### Environment configuration

Clone the repository and create your local configuration:

```sh
git clone https://github.com/miabi-io/miabi.git
cd miabi
cp .env.example .env
```

`.env.example` already sets `MIABI_DEV_MODE=true` for local work. `MIABI_ADMIN_EMAIL` and
`MIABI_ADMIN_PASSWORD` set the first admin account you sign in with. The
[configuration reference](../getting-started/configuration.md) lists every other setting.

### Running dependencies

Start PostgreSQL and Redis in Docker:

```sh
docker compose -f compose.dev.yaml up -d postgres redis
docker compose -f compose.dev.yaml down    # stop them when you are done
```

### Running API, worker and console

Run each in its own terminal:

```sh
make run        # API server on http://localhost:9000, worker embedded
make dev-ui     # web console with hot reload on http://localhost:3000
```

The console dev server proxies `/api/v1` to `:9000`. `make worker` runs the background worker as a
separate process when you want to test it on its own. To build a single binary with the console
embedded, run `make build-all`. The OpenAPI document is served at `/docs` and `/openapi.json` on
any running instance.

## Project Structure

| Path | Contents |
|---|---|
| `cmd/miabi/` | Entry point: `server`, `worker` and the other subcommands |
| `internal/routes/`, `internal/handlers/` | HTTP routes (with their OpenAPI docs) and handlers |
| `internal/services/` | Business logic, one package per domain |
| `internal/storage/` | PostgreSQL, Redis, repositories and migrations |
| `internal/worker/`, `internal/cron/` | Queued tasks and scheduled jobs |
| `internal/declarative/` | Manifest kinds and `apply` |
| `internal/enterprise/` | Enterprise Edition code |
| `pkg/` | Reusable packages, Apache-2.0 (installer and stack engine) |
| `web/` | Web console: Vue 3, TypeScript, Vite, Pinia |
| `schema/` | Generated JSON Schemas for manifests |

Requests flow from routes through middlewares and handlers to services and repositories. Keep
handlers thin: logic belongs in services, queries in repositories.

### Community Edition

Everything outside `internal/enterprise/` is the Community Edition. It must build and pass its tests
without the `enterprise` build tag:

```sh
go build ./cmd/miabi
go test ./...
```

### Enterprise Edition

Enterprise code lives under `internal/enterprise/` and needs the `enterprise` build tag, which
`make run`, `make build` and `make test` use by default. Core code talks to it through the
`enterprise.EE` interface; without the tag, `internal/enterprise/ce_stub.go` supplies a Community
implementation. Enterprise routes check the license and answer `402 Payment Required` when no valid
license is installed.

### Reusable packages

Code under `pkg/` is Apache-2.0 and must never import `internal/`, so the permissive packages never
link AGPL code. `pkg/license_boundary_test.go` enforces this.

### Documentation

User documentation lives in the separate [docs repository](https://github.com/miabi-io/docs).
Every page has an **Edit this page** link to its source. Preview it locally:

```sh
npm install
npm start
```

Add a new page to `sidebars.ts` so it shows up in the navigation.

## Pull Requests

### Branching strategy

Branch from `dev` and open your pull request against `dev`. Use a short, descriptive branch name
such as `fix/backup-retention` or `feat/route-export`.

### PR requirements

- One change per pull request, linked to the issue it addresses.
- A description of what changed and why, and how you tested it.
- Screenshots for web console changes.
- The [contribution license statement](#contributor-license-agreement) at the start of the
  description. The pull request template already contains it.
- CI passing.

### Tests and documentation

Add or update tests for the behaviour you change. Run the full set of checks before pushing:

```sh
go build ./cmd/miabi && make build     # both editions compile
go test ./... && make test             # tests, both editions
make lint                              # go vet and golangci-lint
golangci-lint run --build-tags enterprise
npm --prefix web run build             # console type-check and build
```

After changing manifest types, run `make schema` and commit the regenerated files under `schema/`.
After adding or changing API routes, also run `go test ./internal/routes/...`, which checks that every
route goes through the scope guard.

Open a matching pull request in the [docs repository](https://github.com/miabi-io/docs) when you
change user-facing behaviour.

### Commit conventions

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(apply): topology for posted manifests
fix(backups): keep the newest recovery point on retention
docs: update About description
ci: pin cosign-installer to v4.1.4
```

Use `feat`, `fix`, `docs`, `refactor`, `test`, `ci` or `chore`, with an optional scope such as
`feat(web):`. Write the summary in the imperative mood, in lower case. Keep the body to one short
paragraph, if any.

### Code formatting

- Go: format with `gofmt` and keep `make lint` clean for both builds.
- Web console: keep `npm --prefix web run build` clean; it runs `vue-tsc` first.
- Comments explain *why*, never *what*: a single line stating a constraint or gotcha the code cannot
  express. Comments that restate the code, section headers and change notes are removed in review.
  Exported identifiers do not get a doc comment by default.
- Match the surrounding code's naming, error handling and patterns.
- Schema changes go through the GORM models plus a migration in `internal/storage/migration`.

### License headers

Every new Go file outside `pkg/` and `internal/enterprise/` starts with this header:

```go
// Copyright (c) 2026 Jonas Kaninda.
//
// This file is part of Miabi.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
```

Files under `pkg/` carry the Apache-2.0 header, and files under `internal/enterprise/` the Miabi
Enterprise License header; copy them from an existing file in that directory.

## Licensing and Contributions

### Open-core model

Miabi is open-core. Almost all of it is free software; a small set of Enterprise features is
commercially licensed. [LICENSING.md](https://github.com/miabi-io/miabi/blob/main/LICENSING.md)
has the full breakdown, and [Licensing](../editions/licensing.md) explains how to get an
Enterprise license.

### Community Edition licensing

The Community Edition, meaning everything outside `pkg/` and `internal/enterprise/`, is licensed
under the
[GNU Affero General Public License v3.0 or later](https://github.com/miabi-io/miabi/blob/main/LICENSE)
(`AGPL-3.0-or-later`).

### Reusable packages licensing

Everything under `pkg/` is licensed under the
[Apache License 2.0](https://github.com/miabi-io/miabi/blob/main/pkg/LICENSE), so the
[miabi CLI](https://github.com/miabi-io/cli) and third-party tools can embed the installer engine.

### Enterprise licensing

Files under `internal/enterprise/`, and any file carrying the Miabi Enterprise License header, are
licensed under the
[Miabi Enterprise License](https://github.com/miabi-io/miabi/blob/main/internal/enterprise/LICENSE.md),
not the AGPL.

### Commercial licensing

Miabi is also offered under a commercial license for anyone the AGPL does not suit. For commercial
licensing, contact the maintainers.

### Contributor License Agreement

So that contributions can be distributed under all of these licenses, every pull request must start
with the following statement:

```
By creating this pull request, I grant Jonas Kaninda and any entity authorized by him, including successors and assigns, a perpetual, worldwide, non-exclusive, irrevocable, royalty-free, transferable and sublicensable license to use, reproduce, modify, create derivative works of, distribute, and otherwise exploit these contributions under any terms, including the AGPL-3.0-or-later, Apache-2.0, commercial, and Miabi Enterprise licenses.

This grant includes a license under any patent claims I own or control that are necessarily infringed by my contributions or their combination with the project.

I represent that I have the legal right to grant these rights and that my contributions are original work or appropriately licensed for submission.
```

Larger contributions may be asked to sign a more formal contributor license agreement.

## Getting Help

### Questions

For questions about developing on Miabi, ask in
[GitHub Discussions](https://github.com/miabi-io/miabi/discussions). Bugs and feature requests go
to [GitHub issues](https://github.com/miabi-io/miabi/issues).

### Maintainers

Miabi is maintained by [Jonas Kaninda](https://github.com/jkaninda). Reach the maintainers through
Discussions or an issue. For security reports, follow the
[security policy](#security-reporting); for commercial licensing, contact the maintainers directly.
