---
name: godot-qa-release-readiness
description: "Plan release-candidate QA, risk-based validation, go/no-go decisions, and hotfix rollback for Godot games. Use when assessing a build for launch, store submission, a platform release, or a production hotfix."
triggers:
  - "release readiness"
  - "release candidate"
  - "QA"
  - "go no-go"
  - "regression testing"
  - "hotfix"
  - "rollback"
---

# Godot QA & Release Readiness

Release readiness is an evidence-based decision about a specific build, not a feeling that development is finished. Apply this workflow to documented desktop, mobile, and web candidates; adapt platform checks to the actual store and device requirements. Console certification is outside this reference's current scope.

## Scope and Boundaries

- This reference covers test planning, evidence, release gates, and operational handoff. Use [Export & Deploy](12-godot-export-deploy.md) for build settings and [Testing](17-godot-testing.md) for test implementation.
- A clean import, clean log, successful launch, or passing headless suite proves only the behavior it exercised. Visual, input, performance, purchase, and platform acceptance require their own evidence.
- Record the exact Godot version, export preset, renderer, target hardware, OS/browser, addon versions, backend environment, and candidate hash. Do not merge results from different candidates.
- **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.** This checklist cannot certify compliance or replace counsel, a privacy professional, a tax adviser, a ratings specialist, or current platform requirements.

## Lifecycle Workflow

### 1. Define the Release Candidate

1. Freeze scope and identify included changes, excluded changes, and known issues.
2. Assign a semantic version and platform build code; tag the source revision.
3. Produce signed release-mode exports from the pinned engine and templates.
4. Record artifact hashes, file sizes, signing identity, and build settings without storing secrets.
5. Separate game version, backend content version, and store build code so support can identify each layer.

### 2. Build a Risk-Based Test Matrix

Prioritize by player impact and likelihood, not by how convenient a feature is to test.

| Area | Minimum evidence |
|------|------------------|
| Boot and scene flow | Clean install launches to main menu; new game, continue, pause, quit, and relaunch work |
| Core loop | Complete representative start-to-finish session on every target input class |
| Persistence | New save, overwrite, corrupt save, migration, missing directory, and read-only storage |
| Progression | Continue existing saves; verify old-version migration and recovery |
| UI and accessibility | Supported aspect ratios, resolution changes, text scaling, remapping, safe areas |
| Audio | Mix, mute, device switch, interruption, suspend/resume |
| Input | Keyboard/mouse, gamepad, touch; focus loss and reconnect where supported |
| Performance | Fixed benchmark scene on minimum-spec device with frame time, memory, and load time |
| Network | Latency, packet loss, reconnect, timeout, version mismatch, duplicate events |
| Commerce | Sandbox purchase, restore, cancel, failure, pending state, receipt validation |
| Platform | Store sandbox, required disclosures, entitlements, age gates, backgrounding |
| Upgrade | Previous public build upgrades in place without losing data or credentials |

Write each scenario with preconditions, exact steps, expected result, owner, platform, and evidence location. Mark untested combinations explicitly rather than implying coverage.

### 3. Automate Stable Checks

- Run import/parser checks and unit tests on the same engine version as the release.
- Cover serialization, save migration, economy calculations, inventory rules, and content validation with deterministic tests.
- Use integration tests for scene lifecycle, UI state, input actions, and signals.
- Run headless tests in CI, then run renderer-dependent and platform tests on suitable hardware.
- Keep flaky tests visible: quarantine only with an owner, reason, expiry date, and manual replacement check.

Example CI sequence from the project root; confirm the installed GdUnit4 runner path:

```bash
godot --headless --path . --editor --quit
godot --headless --path . -s addons/gdUnit4/bin/GdUnitCmdTool.gd --run-tests
godot --headless --path . --export-release "Windows Desktop" "builds/game.exe"
```

These commands illustrate the sequence, not proof that a specific platform or runner succeeded.

### 4. Execute Candidate and Soak Tests

1. Install the candidate through the same channel a player will use, not only through the editor.
2. Execute critical-path tests first: boot, new game, core loop, save, purchase if applicable, exit, and upgrade.
3. Soak the longest supported session to catch leaks, accumulating nodes, unbounded logs, and memory growth.
4. Exercise offline/online transitions and backend outages. Degraded mode must be understandable and recoverable.
5. Test minimum hardware, maximum supported settings, and target-store hardware where required.
6. Re-run affected tests after every candidate replacement; a new binary invalidates the old candidate's approval.

### 5. Triage and Decide

Classify findings consistently:

- **Blocker:** data loss, unrecoverable boot, crash on a common path, broken core loop, security exposure, or failed mandatory submission requirement.
- **High:** major feature failure with no acceptable workaround.
- **Medium:** impaired experience with a safe, documented workaround.
- **Low:** cosmetic or minor issue with limited impact.

Use an explicit go/no-go meeting. The release owner records the decision, accepted risks, waived issues, approvers, and expiry of any waiver. Never convert “no time to test” into “pass.”

### 6. Submit, Monitor, and Prepare Recovery

- Archive the approved artifact, source revision, evidence, known issues, and store submission metadata.
- Monitor crashes, startup failures, backend errors, purchase failures, and review feedback after staged rollout.
- Define hotfix triggers, rollback boundaries, save-compatibility rules, and player communication before launch.
- For backend-driven incidents, prefer disabling the affected feature or content remotely when client rollback is unsafe.
- For client hotfixes, rebuild, re-test, increment platform build codes as required, and repeat the relevant readiness gates.

## Inputs

- Pinned Godot/editor, export template, addon, and backend versions.
- Supported platform, device, OS/browser, renderer, locale, and input matrix.
- Release notes, acceptance criteria, and changes since the previous public build.
- Save-format and backend compatibility policy.
- Minimum performance budgets and representative benchmark scenes.
- Store test accounts, sandbox purchase products, entitlements, and test devices.
- Known-issue list, previous release evidence, support contacts, and rollback authority.

## Deliverables

- Release-candidate manifest with hashes and build identity.
- Risk-based test matrix, executed results, and explicit coverage gaps.
- Defect ledger with severity, owner, reproduction, workaround, and retest evidence.
- Performance, soak, upgrade, and network reports where applicable.
- Signed go/no-go record with accepted risks and named approvers.
- Rollback/hotfix runbook and post-launch monitoring plan.
- Player-facing known-issues notes and support escalation path when needed.

## Cross-Functional Handoff

| From | To | Handoff |
|------|----|---------|
| Engineering | QA | Candidate manifest, changed systems, test hooks, known risks |
| QA | Release owner | Evidence summary, unresolved defects, coverage gaps, recommendation |
| Design/Production | QA | Acceptance criteria, supported configurations, intended experience |
| Backend/Platform | QA | Environment parity, failure modes, test accounts, compatibility rules |
| QA | Support/Community | Verified known issues, workarounds, escalation tags |
| Release owner | Launch team | Approved artifacts, go/no-go record, rollout and rollback decision |
| Support/Community | Engineering | Reproducible player reports grouped by build, device, and backend version |

## Release Readiness Checklist Template

```markdown
# Release Readiness — <game> <version> <platform>

## Candidate Identity
- Source revision: <commit/tag>
- Godot version / export templates: <versions>
- Export preset / renderer / signing profile: <values>
- Artifact path / SHA-256 / size: <values>
- Store build code / backend content version: <values>
- Test environment and date: <values>

## Risk and Coverage
| Risk area | Platforms/devices | Status | Evidence | Owner |
|-----------|-------------------|--------|----------|-------|
| Boot and core loop | <matrix> | <pass/fail/not run> | <link> | <name> |
| Save upgrade | <matrix> | <status> | <link> | <name> |
| Performance/soak | <matrix> | <status> | <link> | <name> |
| Network/commerce | <matrix> | <status> | <link> | <name> |

## Open Issues
| ID | Severity | Reproduction | Workaround | Owner | Waiver expiry |
|----|----------|--------------|------------|-------|---------------|
| <id> | <severity> | <steps> | <text> | <name> | <date/none> |

## Decision
- Decision: <go / conditional go / no-go>
- Approvers: <names/roles>
- Conditions and accepted risks: <text>
- Rollout stages and monitoring window: <text>
- Hotfix/rollback trigger and owner: <text>
```

## Common Failure Modes

- Approving one candidate but shipping a rebuilt artifact with a different hash.
- Treating editor playtests or headless success as platform acceptance.
- Testing only new saves and missing migration from the previous public version.
- Ignoring low-end devices, long sessions, suspend/resume, or offline transitions.
- Testing commerce only in production or only on the developer's account.
- Closing defects without retesting on the final candidate.
- Letting store review delay reveal missing account, metadata, or disclosure dependencies.
- Promising rollback without a save-compatible strategy or backend versioning plan.
- Recording platform/legal approval without evidence from the responsible reviewer.

## Sources and Limitations

Sources: [Godot exporting](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html), [Godot command line](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html), [Godot testing guidance](https://docs.godotengine.org/en/stable/contributing/development/testing/index.html), and the target store's current developer documentation. These are starting points, not a verified store-policy snapshot. Requirements change by platform, territory, release type, and date; validate against current official sources. **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.**

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Export & Deploy](12-godot-export-deploy.md)
- [Performance](13-godot-performance.md)
- [File I/O & Persistence](14-godot-file-io.md)
- [Networking](16-godot-networking.md)
- [Testing](17-godot-testing.md)
- [Localization](19-godot-localization.md)
- [Launch & Storefront](30-launch-storefront-marketing-community.md)
- [Live Ops & Analytics](31-live-ops-analytics-monetization.md)
- [Legal, Rights & Compliance](32-legal-rights-compliance.md)

## Verification Checklist

- [ ] The source revision, candidate hash, engine/templates, renderer, and store build code are recorded.
- [ ] Every target platform has clean-install, core-loop, exit, and relaunch evidence.
- [ ] Upgrade from the previous public build preserves or safely migrates player data.
- [ ] Performance and soak checks ran on named minimum and representative hardware.
- [ ] Network outage, reconnect, backend mismatch, and commerce failure paths were tested where applicable.
- [ ] Every unresolved issue has a severity, owner, workaround or waiver, and expiry.
- [ ] The go/no-go decision names approvers and refers to the exact approved artifacts.
- [ ] Rollout monitoring, hotfix triggers, and rollback limits have named owners.
- [ ] Support and community teams received verified known issues and escalation instructions.
- [ ] Legal, privacy, tax, ratings, and platform-policy questions are assigned for qualified review rather than self-certified.
