# Rolling milestones and Pages delivery

The milestone assignment workflow reopens an existing Backlog triage or Dependency maintenance milestone when unassigned work arrives. It creates the milestone only when there is no matching title. Verify changes with isolated GitHub metadata and an on-demand run from the default branch. For Pages workflow upgrades, verify artifact upload on a real Pages publication and check the served public routes.

# Verified CI test reporting

Issue #22 preserves `sh scripts/check.sh` as the foundation entrypoint and its fail-fast checks. With AROHA_TEST_REPORTS=1 it runs the structured unittest result adapter and retains bounded JSONL outcomes for the trusted delivery observer; without the flag the original unittest invocation remains. The entrypoint contract test covers both paths and early link-check failure. Main run 41357543032 passed all 21 cases; automatic trusted observer 41357567140 reported its actual outcomes, with tenant-searchable BizEvents and OTLP signals. Delivery module ownership is separate in skills/catalog.json. Historical template observations below are retained as historical context.

# Foundation tooling continuation

- Scope: resolve template issues #9–#18: instruction owners, schemas/tooling, examples, agent intake, license, protection, bootstrap removal and SemVer.
- Reviewed implementation revision: 953717c787dd37d1500c04767f818f4e0a0faffd. The continuation/catalog pointer was updated afterward; verify current-head CI separately.
- Original source baseline inspected: f3d497930c732c557b2cbbd12c04450584fa0813. Subsequent reviewed action upgrades are PRs #3 and #4 (merged); the maintenance PR is linked from issues #9–#18.
- Implemented locally: canonical policy routing; schemas and accumulated diagnostics; shared check command/JSON mode/link checker; synthetic fixtures; MIT license; agent pointers/forms; safe ruleset preview/apply; valid template version 1.9.0.
- Local execution: `sh scripts/check.sh` passed all 21 tests and local Markdown links during implementation; all bundled skills and installed app-launchpad validate. These are working-tree results, not an assertion about a later head. Inspect the maintenance PR's live current-head CI before relying on a committed revision.
- Repository settings: active main ruleset 26130401 verified via GitHub read-back (PR, foundation check/up-to-date base, no force push/deletion, no bypass actors). Procedure: [repository ruleset](../../docs/repository-ruleset.md).
- Source delivery: inspect live issue/PR and remote merge state; tag v1.9.0 must point to the verified maintenance merge. Application/provider deployment is inapplicable to these local tools.
- Dynatrace: chosen platform for consumers; no live observer/tenant integration or signal verification is configured here.
- Remaining review responsibility: enumerate actual services and keep instructions semantically fresh. Validation cannot infer undeclared architecture. After interrupted generation, inspect locks/catalog/files before recovery.
- Next consumer action: generate the full template, record version/revision, decide the app's license and architecture, register actual services, and replace pending service facts with inspected implementation details. The removed partial bootstrap is not a supported adoption path.
