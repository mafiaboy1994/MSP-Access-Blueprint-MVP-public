# Contributing

Thank you for helping MSPs reason about delegated access more safely.

## Clean-room requirement

Contribute only work you have the right to publish. Use public vendor documentation and fictional examples. Do not submit employer code, internal naming conventions, customer data, tenant identifiers, exported group lists, proprietary policies or copied CIPP source.

Keep private blueprint YAML and JSON files in `local-data/` or outside the repository. Review the staged files before committing so that only fictional examples are included.

If a validation rule represents provider behaviour, link the primary public documentation in `docs/provider-limitations.md` and add a focused test. If the platform behaviour is unclear, prefer a warning or documented limitation over an unsupported claim.

## Development

```sh
npm install
npm run check
```

Keep the v0.1 trust boundary intact: no authentication, telemetry, live discovery, tenant writes or hidden network calls. Discuss any proposal that changes that boundary before implementation.

Blueprint schema changes should preserve import compatibility when practical. During the alpha phase, document breaking changes and update the fictional sample and tests in the same pull request.

## Versioning

Every pull request into `main` must advance the app by one semantic version increment. Group related changes in a single PR so they share one version. Use patch for fixes, documentation and maintenance, minor for features, and major for a deliberate major release. The app header shows the version from `package.json`. The blueprint document schema has its own version.

On `dev` or your working branch, fetch `main` and choose one increment before opening the PR. For a patch, run the following commands.

```sh
git fetch origin
npm run version:bump -- patch
npm run version:check -- origin/main
```

Use `minor` or `major` when appropriate. The bump is calculated from your local `origin/main` ref. You can supply another Git ref as the last argument. Repeating the same bump against the same base keeps the selected version. Commit the changes to `package.json` and `package-lock.json` with your PR. The release workflow creates the tag and GitHub Release after CI passes on `main`. If another PR merges first, update your working branch from `main` and run the command again against the new base.

For maintainers, wait for the `verify` job in the **CI** workflow to run on the first PR. Then configure an active branch ruleset for `main` under **Settings → Rules → Rulesets**. Require a pull request, require the `verify` check from GitHub Actions, and require the branch to be up to date before merging. Leave the bypass list empty if the rule should also apply to maintainers. [GitHub branch rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

