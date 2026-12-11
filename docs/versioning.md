# App versioning

Pull requests into `main` must advance the app by one stable semantic version increment. The app version comes from `package.json` and appears in the app header. The blueprint document schema has its own version.

## Choose a version interactively

Run these commands from `dev` or your PR branch.

```sh
git fetch origin
npm run version:pick
```

The picker shows your working app version, the version on `origin/main`, and the three available versions. Enter `1`, `2`, or `3`, or type `patch`, `minor`, or `major` to apply the displayed choice. Press Enter on a blank line or type `q` to cancel. If your branch already has a version selected, the picker marks it. Choosing it again keeps that version. Choosing another option replaces the selected version for the same release base.

## Run a version command directly

| Change | Command | Result from `0.1.1` |
| --- | --- | --- |
| Patch for fixes, documentation, or maintenance | `npm run version:bump -- patch` | `0.1.2` |
| Minor for features | `npm run version:bump -- minor` | `0.2.0` |
| Major for a deliberate major release | `npm run version:bump -- major` | `1.0.0` |

The bump and picker use the version on the local `origin/main` ref by default, so a bump already on `dev` does not compound when you rerun the command. For a different release base, pass a branch, tag, or commit SHA as the last argument. Use `origin/main` when preparing a PR into `main`.

```sh
npm run version:pick -- origin/main
npm run version:bump -- patch origin/main
```

## Verify and release

| Command | What it verifies |
| --- | --- |
| `npm run version:check` | The app version is a stable `MAJOR.MINOR.PATCH` and matches the lockfile. |
| `npm run version:check -- origin/main` | The file versions agree and the app version is one of the three valid increments from `origin/main`. |

The version commands update `package.json` and `package-lock.json` together. Review and commit the changes with your PR, then push your branch. If another PR merges first, fetch and bring `dev` up to date with `main`, resolve any conflicts in the version files, and rerun the picker against the new base. GitHub Actions creates the tag and GitHub Release after CI passes on `main`. See [hosting and releases](hosting.md#github-releases).
