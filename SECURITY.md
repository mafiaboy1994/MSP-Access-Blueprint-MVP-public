# Security policy

## Supported version

The latest commit on the default branch is supported during the pre-release period.

## Reporting

Do not open a public issue for a vulnerability that could expose imported blueprint data or produce unsafe deployment output. Contact the repository owner privately using the security-reporting method configured on the eventual GitHub repository.

Until a private reporting address exists, do not publish the repository as production-ready. This scaffold intentionally contains no credentials, tenant connection or deployment action.

## Data handling

Blueprints remain in browser memory and local storage unless the user explicitly downloads a file. There is no telemetry or remote persistence. Users should still avoid importing real customer data on shared or untrusted devices.

