---
name: godot-production-management-scope
description: "Plan and control Godot game production scope, milestones, risks, acceptance criteria, and cross-functional handoffs. Use when defining an MVP, estimating work, managing change requests, or preparing a release readiness review."
---

# Production Management and Scope Control

Manage production as an evidence-driven loop: **scope → plan → build → validate → accept → maintain**. This reference is the delivery contract for a Godot project, not a replacement for technical references or a specific project-management tool.

## Scope Boundary

This reference covers:

- product pillars, target audience, platforms, and supported engine versions;
- MVP boundaries and explicit non-goals;
- milestones, dependencies, ownership, risks, and change control;
- definition of ready and definition of done;
- release readiness, handoff, and post-release maintenance.

It does not prescribe sprint software, staffing ratios, budgets, store policies, or Godot APIs. Use [Workflow and Versioning](00-workflow-and-versioning.md) for execution rules, [Export and Deployment](12-godot-export-deploy.md) for packaging, and [Testing](17-godot-testing.md) for test design.

## Inputs

Collect these before committing to dates:

- **Product intent:** one-sentence experience, audience, pillars, comparable player expectations.
- **Technical baseline:** exact Godot version, renderer, language, platforms, minimum hardware, addons.
- **Content inventory:** required scenes, levels, characters, UI states, languages, audio, and narrative variants.
- **Constraints:** budget, team capacity, external dependencies, accessibility commitments, release window.
- **Quality bar:** target frame rate, crash threshold, content completeness, and known limitations policy.
- **Existing evidence:** repository state, test coverage, profiling captures, previous release notes.

If platform or engine support is undecided, record an assumption and keep it out of the critical path until validated.

## Lifecycle Workflow

### 1. Discover and Frame

1. Write three to five experience pillars that can resolve feature disputes.
2. Name the target player, supported devices, input methods, and launch languages.
3. Map the complete player journey: install → first run → core loop → failure/retry → completion → replay.
4. List unknowns that could invalidate scope; schedule spikes before dependent production work.

**Exit gate:** the team agrees on the problem, audience, platform matrix, and measurable success criteria.

### 2. Define the MVP

For each proposed feature, record player value, implementation cost, dependencies, and validation method. Classify it as:

- **Must:** the core loop is incomplete or unusable without it.
- **Should:** strongly improves the experience but has a viable fallback.
- **Could:** valuable after the release criteria pass.
- **Won't:** explicitly deferred for this release.

Protect a vertical slice first: one representative scene using final input, UI, save, audio, and export paths. A slice that reaches an exported build de-risks more than several disconnected prototypes.

**Exit gate:** every must-have has an owner, acceptance criteria, and a testable target build.

### 3. Plan and Baseline

1. Break must-haves into deliverables small enough to review, not merely coding tasks.
2. Identify the critical path and external handoffs: art supply, localization, licensing, SDK access, certification.
3. Estimate with ranges; include integration, content revision, accessibility, testing, and export time.
4. Assign one accountable owner per deliverable and one reviewer for acceptance.
5. Record the baseline scope, schedule, assumptions, and contingency in a versioned plan.

**Exit gate:** dependencies have dates and owners; unresolved blockers have a fallback.

### 4. Produce and Review

- Keep a short decision log; link decisions to affected requirements.
- Review working content in the engine at target resolution and on representative hardware.
- Update remaining work from accepted evidence, not percent-complete optimism.
- Run a regular risk review: probability, impact, trigger, mitigation, owner.
- Demo complete journeys; isolated features do not demonstrate integration.

**Exit gate:** release-candidate scope is feature-complete and integration blockers are resolved.

### 5. Validate and Accept

Use the lightest evidence that answers each release question. A milestone is accepted only when its checklist, target build, and known issues are reviewed together. Separate:

- **Blockers:** data loss, crashes on core paths, inaccessible mandatory interactions, missing required content.
- **Major:** significant degradation with a workable workaround.
- **Minor:** cosmetic or low-frequency issues without meaningful player harm.

Never lower a requirement silently. Record a waiver with impact, owner, expiry, and communication plan.

**Exit gate:** named stakeholders accept the candidate, its evidence, and its residual risks.

### 6. Release and Maintain

Tag the source revision, freeze the candidate, run export smoke tests, and archive release evidence. After launch, triage feedback against the original pillars. Feed recurring defects back into pipeline or quality improvements rather than expanding scope indefinitely.

## Deliverables

- **Production plan:** pillars, scope tiers, milestones, owners, dependencies, and acceptance gates.
- **Scope baseline:** approved requirements plus explicit non-goals and assumptions.
- **Risk register:** ranked risks, triggers, mitigations, and contingency decisions.
- **Decision log:** context, options, decision, owner, date, and affected work.
- **Readiness report:** build identity, evidence summary, open defects, waivers, and recommendation.
- **Handoff package:** source revision, content locations, operating instructions, and rollback path.

## Cross-Functional Handoff

| From → To | Handoff artifact | Acceptance condition |
|-----------|------------------|----------------------|
| Production → Design | Approved MVP and acceptance criteria | Every required journey has a success condition |
| Design → Engineering | Annotated flows and interaction rules | Ambiguous states and failure cases are resolved |
| Art/audio/narrative → Engineering | Indexed assets, briefs, and variant rules | Imports resolve and content owners approve placeholders |
| Engineering → QA | Candidate build and changed-risk map | Reproducible paths and test environments are available |
| QA → Production | Evidence-backed defect summary | Severity and release impact are agreed |
| Production → Release owner | Signed readiness record | Blockers are closed or explicitly waived |

A handoff is complete when the receiver can act without guessing. “Sent the files” is not acceptance.

## Common Failure Modes

- **Scope without non-goals:** every request becomes implicitly required.
- **Feature-complete theater:** isolated demos hide broken save, pause, input, or export paths.
- **Hidden integration work:** importing, accessibility, localization, and platform testing are scheduled last.
- **Moving acceptance criteria:** success changes after implementation without a recorded decision.
- **Ownerless dependencies:** external art, audio, translations, or SDK approval block the critical path.
- **Percent-complete reporting:** activity is mistaken for validated player value.
- **Premature optimization:** performance work starts before representative content exercises the build.
- **Release amnesia:** no reproducible tag, evidence bundle, or rollback instructions exist.

## Production Plan Template

```markdown
# Production Plan — <Project / Release>

## Intent
- Player experience:
- Audience:
- Pillars:
- Supported platforms / engine / renderer:
- Success measures:

## Scope
| Tier | Deliverable | Player value | Owner | Acceptance evidence |
|------|-------------|--------------|-------|---------------------|
| Must | <item> | <value> | <name> | <test/demo> |
| Should | <item> | <value> | <name> | <test/demo> |
| Could | <item> | <value> | <name> | <test/demo> |

Non-goals:
Assumptions:

## Milestones
| Gate | Target | Included scope | Entry criteria | Exit evidence |
|------|--------|----------------|----------------|---------------|
| <gate> | <date> | <items> | <criteria> | <evidence> |

## Dependencies and Risks
| Item | Type | Owner | Needed by | Trigger | Mitigation / fallback |
|------|------|-------|-----------|---------|-----------------------|
| <item> | <dependency/risk> | <name> | <date> | <signal> | <action> |

## Change Control
- Request:
- Scope/schedule impact:
- Options considered:
- Decision and approver:
- Effective milestone:

## Readiness
- Candidate build / commit:
- Blockers:
- Waivers and expiry:
- Recommendation: go / no-go / conditional
- Rollback:
```

## Related References

- [Workflow and Versioning](00-workflow-and-versioning.md)
- [Project Setup](01-godot-project-setup.md)
- [Godot Testing](17-godot-testing.md)
- [Performance](13-godot-performance.md)
- [Export and Deployment](12-godot-export-deploy.md)

## Sources and Limitations

Synthesized from the GodoMaster workflow contract and standard iterative production practice. This is a planning framework, not a guarantee of schedule or staffing adequacy. Tool-specific policies, certification rules, and legal obligations must be checked for the actual release.

## Verification Checklist

- [ ] Pillars, audience, target platforms, and exact Godot version are recorded.
- [ ] Every must-have has an owner, acceptance criteria, and validation evidence planned.
- [ ] Non-goals and assumptions are visible to all contributors.
- [ ] A representative vertical slice reaches an exported build before broad content production.
- [ ] Critical-path dependencies include art, audio, localization, accessibility, and release tasks.
- [ ] Risks have triggers, owners, mitigations, and fallback decisions.
- [ ] Scope changes record schedule impact, approver, and the milestone they alter.
- [ ] Release readiness distinguishes blockers, waived issues, and untested behavior.
- [ ] The accepted build has a source tag, evidence bundle, and rollback instructions.
