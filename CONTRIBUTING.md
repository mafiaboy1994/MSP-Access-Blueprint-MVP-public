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

