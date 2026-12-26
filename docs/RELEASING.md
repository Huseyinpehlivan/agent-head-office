# Release & Publishing Guide

This document describes the controlled release process for **Agent Head Office** (`@huseyinpehlivan/agent-head-office`).

Releases are **tag-driven**: `.github/workflows/release.yml` never commits to or mutates `main` automatically. A release runs only when an explicit SemVer tag (`vX.Y.Z`) matching `package.json` is pushed (or re-run via `workflow_dispatch` against an existing tag).

---

## 1. Pre-Release Checklist

Before tagging a new version on `main`, ensure every check passes locally:

```bash
npm ci
npm run security:check
npm run typecheck
npm test
npm run build
npm run test:package
npm audit --omit=dev --audit-level=high
```

Also verify:
- [ ] `CHANGELOG.md` moves items from `[Unreleased]` into `[vX.Y.Z] - YYYY-MM-DD`.
- [ ] `package.json` and `package-lock.json` share the exact target SemVer version (`X.Y.Z`).
- [ ] All PRs intended for the release are merged to `main` and CI is green on Ubuntu, macOS, and Windows.
- [ ] No untracked artifacts, `.env` files, or local telemetry logs exist (`git status` is clean).

---

## 2. Version Bump (Via Pull Request to `main`)

Because `main` is never auto-modified by GitHub Actions, prepare the version bump in a small release PR:

```bash
git checkout main
git pull --ff-only origin main
git checkout -b release/vX.Y.Z

# Update package.json and package-lock.json without creating a tag yet
npm version X.Y.Z --no-git-tag-version

# Update CHANGELOG.md, then re-verify
npm run security:check
npm run typecheck
npm test
npm run test:package
```

Commit, push `release/vX.Y.Z`, open a PR against `main`, wait for cross-platform CI to pass, and merge.

---

## 3. Creating and Pushing the Release Tag

Once the release PR is merged into `main`:

```bash
git checkout main
git pull --ff-only origin main

git tag -a vX.Y.Z -m "Release vX.Y.Z"
git push origin vX.Y.Z
```

What `.github/workflows/release.yml` does automatically upon tag push:
1. Validates the tag format (`vX.Y.Z`) and checks out `refs/tags/vX.Y.Z`.
2. Verifies `package.json` version matches `X.Y.Z` (fails fast on mismatch).
3. Runs `npm ci`, `security:check`, `typecheck`, `test`, `build`, and `test:package`.
4. Packs the npm tarball (`npm pack`) and creates the release archive (`agent-head-office-vX.Y.Z.tar.gz`).
5. Creates or updates the GitHub Release with both artifacts attached and auto-generated release notes.
6. Publishes `@huseyinpehlivan/agent-head-office` to **GitHub Packages** (`https://npm.pkg.github.com`) using `GITHUB_TOKEN`.

---

## 4. Enabling Automatic Public `npmjs.org` Publishing

By default, `.github/workflows/release.yml` always publishes to **GitHub Packages** (`https://npm.pkg.github.com`) using `GITHUB_TOKEN`.

To also publish every tagged `vX.Y.Z` release automatically to public **`npmjs.org`** (enabling zero-auth `npx @huseyinpehlivan/agent-head-office start`):

1. Create a granular access token on `npmjs.org` with **Read and write** permission for `@huseyinpehlivan/agent-head-office`.
2. Add it to GitHub under **Repository Settings → Secrets and variables → Actions → New repository secret** named `NPM_TOKEN`.

When `NPM_TOKEN` is present, `.github/workflows/release.yml` automatically publishes to both GitHub Packages and `https://registry.npmjs.org`. When `NPM_TOKEN` is not set, the `npmjs.org` step is skipped cleanly without failing the release.

> Never commit `.npmrc` tokens or personal credentials into the repository.

---

## 5. Post-Release Verification

1. Confirm the GitHub Release page lists both `agent-head-office-vX.Y.Z.tar.gz` and the `.tgz` npm tarball.
2. Confirm the package version appears under **Packages** on GitHub.
3. Smoke-test `agent-head-office --version` and `agent-head-office start` from the published artifact.
