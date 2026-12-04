---
name: godot-legal-rights-compliance
description: "Track Godot game rights, licenses, contracts, privacy, tax, ratings, and platform-policy obligations from asset intake through live operations. Use for provenance registers, third-party reviews, compliance gates, and incident or takedown triage."
triggers:
  - "rights"
  - "licensing"
  - "compliance"
  - "privacy"
  - "terms of service"
  - "content rating"
  - "third-party assets"
  - "takedown"
  - "tax"
---

# Godot Legal, Rights & Compliance

This reference is an issue-spotting and handoff system for a Godot project. It helps a team identify obligations, preserve evidence, and route decisions to qualified reviewers. It does not determine whether a use is lawful or certify compliance.

## Scope and Boundaries

- Track rights and obligations from the first asset or service integration through release, live operations, and retirement.
- A license label, purchase receipt, or generated asset is not by itself proof that the intended use, territory, platform, modification, or redistribution is permitted.
- Keep factual records separate from legal conclusions. Record the reviewer, jurisdiction, scope, decision date, and expiry or recheck trigger.
- **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.** Engage qualified counsel for legal questions, privacy professionals for data practices, tax advisers for tax matters, ratings specialists for classifications, and the relevant platform or store authority for current policy interpretation.

## Lifecycle Workflow

### 1. Inventory What the Product Uses

Create one register covering:

- Godot engine, export templates, source code, addons, plugins, GDExtension libraries, and build tools.
- Art, textures, models, animations, audio, fonts, video, maps, datasets, and AI-generated or AI-assisted material.
- Names, logos, characters, brands, trademarks, and promotional claims.
- Contractor, employee, publisher, investor, and collaborator agreements.
- Backend, analytics, advertising, payment, moderation, and customer-support providers.
- Player accounts, telemetry, chat, user-generated content, photos, voice, and cookies or local storage.
- Distribution territories, languages, platforms, prices, subscriptions, and randomized reward mechanics.

For each item, record its source, owner, version, intended use, derivative modifications, redistribution status, and evidence. If provenance is unknown, mark it blocked rather than assuming it is safe.

### 2. Review Rights Before Integration or Publication

1. Read the actual license or contract, not only an asset-store summary.
2. Confirm permitted use in the shipped product, marketing, trailers, and store listings; these may have different terms.
3. Check attribution, notice, source-availability, modification-marking, redistribution, and seat/user limits.
4. Verify that the team has the right entity, territory, term, platform, and sublicensing path needed for distribution.
5. Check third-party dependencies and their transitive licenses.
6. Preserve the license version, purchase record, repository/commit, invoice, and reviewer decision.
7. Add required credits or notices to a tested, player-accessible location.

For open-source software, generate a bill of materials from the locked dependency versions and review notices with qualified personnel when required. For commissioned work, confirm ownership assignment or license scope, moral-rights treatment where applicable, credit obligations, and permission to edit and distribute.

### 3. Gate the Release

Add explicit gates to the release process:

- Every distributed asset and dependency has a provenance record and disposition.
- Contracts and contributor agreements are executed by the correct parties.
- Credits, licenses, privacy notices, terms, and support contacts match the actual build and services.
- Store declarations, ratings questionnaires, age gates, and territory settings have evidence and an approver.
- Payments, taxes, refunds, subscriptions, and randomized rewards have specialist review where applicable.
- Marketing claims and endorsements have substantiation and permission.
- Unresolved issues are visible in the go/no-go record with a named decision-maker.

Do not let a build deadline silently turn “unknown” into “approved.” A reviewer may approve with conditions; record those conditions and verify them against the final artifact.

### 4. Operate Compliance After Launch

- Recheck obligations when adding a provider, SDK, asset pack, locale, territory, monetization mechanic, or data field.
- Monitor policy and license changes that affect locked dependencies or distribution.
- Maintain a request process for access, deletion, correction, consent withdrawal, and other applicable data rights.
- Review data retention and deletion across the client, backend, analytics, support, and vendors.
- Keep player-facing terms and notices versioned; record when and how material changes were communicated.
- Reconcile tax and payment obligations with finance and qualified advisers.
- Sample live content and store listings for claims or rights issues introduced after approval.

### 5. Handle Notices, Incidents, and Retirement

For a complaint, takedown, data incident, chargeback pattern, or policy warning:

1. Preserve the notice, timestamps, affected artifacts, logs, and communication history.
2. Notify the responsible legal/privacy/security/platform owner promptly.
3. Pause disputed distribution, content, or data processing when directed; avoid deleting evidence under a hold.
4. Assess scope by product version, platform, region, asset, provider, and player cohort.
5. Coordinate factual responses through the authorized owner; do not speculate or admit conclusions without approval.
6. Implement the approved remedy and verify it across store listings, builds, backends, and caches.
7. Record root cause, notification obligations, remediation, and prevention work.

At product retirement, revoke credentials, export required records, honor retention or deletion duties, remove or transfer storefront assets, and archive evidence according to the approved schedule.

## Inputs

- Product scope: legal entity, platforms, territories, launch dates, audience, and business model.
- Asset and dependency inventory with sources, versions, receipts, and license texts.
- Executed contracts, contributor assignments, publisher terms, and approval authority.
- Data-flow map covering collection, purpose, storage, sharing, retention, and deletion.
- Store account configuration, current declarations, ratings submissions, and policy notices.
- Product catalog, pricing, taxes, refunds, subscriptions, and randomized reward descriptions.
- Marketing claims, endorsements, brand guidelines, and press/creator permissions.
- Prior notices, incidents, complaints, audits, and open reviewer conditions.

## Deliverables

- Rights and compliance register with evidence links and review status.
- Third-party bill of materials, license/notice bundle, and tested credits screen.
- Contract and contributor-rights checklist with unresolved ownership issues.
- Data inventory and flow map, notice versions, and rights-request procedure.
- Platform/ratings/tax review tracker with approvers and recheck triggers.
- Release compliance gate report and go/no-go evidence package.
- Incident/takedown log, response plan, remediation record, and retirement checklist.

## Cross-Functional Handoff

| From | To | Handoff |
|------|----|---------|
| Asset/Engineering intake | Rights owner | Source, version, license/receipt, intended use, dependencies |
| Rights owner | Qualified reviewer | Factual register, contracts, proposed use, jurisdiction, deadlines |
| Legal/Privacy/Tax/Ratings reviewers | Release owner | Decision, conditions, required wording, territory limits, recheck date |
| Engineering/Data | Privacy reviewer | Actual data flows, SDK behavior, retention, access, deletion capability |
| Marketing/Community | Legal reviewer | Claims, endorsements, creative assets, territory-specific copy |
| Release owner | Storefront/Platform | Approved declarations, notices, ratings evidence, account settings |
| Support/Community | Incident owner | Complaints, notices, affected accounts/builds, preserved evidence |
| Incident owner | Engineering/Marketing | Takedown or change scope, approved response, remediation deadline |

## Rights and Compliance Register Template

```markdown
# Rights & Compliance Register — <game> <period>

## Item Record
- Register ID / item / category: <values>
- Version / source / repository or asset path: <values>
- Owner / supplier / rights holder: <values>
- Intended uses: <code / shipped game / marketing / store / territory>
- Modifications and redistribution: <text>
- License/contract/receipt evidence: <links>
- Attribution or notice requirement: <text/location>
- Privacy/tax/ratings/platform questions: <facts, not conclusions>
- Risk and status: <unknown / in review / approved / conditional / blocked / expired>
- Qualified reviewer / jurisdiction / decision date: <values>
- Conditions, expiry, and recheck trigger: <values>
- Affected builds/platforms and remediation owner: <values>

## Obligation Tracker
| ID | Obligation/question | Owner | Reviewer | Due | Evidence | Status |
|----|---------------------|-------|----------|-----|----------|--------|
| <id> | <text> | <name> | <role> | <date> | <link> | <status> |

## Incident / Notice Log
| Date | Source | Affected item/version/region | Preserved evidence | Decision | Remediation |
|------|--------|-----------------------------|-------------------|----------|------------|
| <date> | <value> | <value> | <link> | <authorized outcome> | <action> |
```

## Common Failure Modes

- Treating an asset-store purchase as unlimited ownership or permission for every platform and marketing use.
- Shipping addons, fonts, music, or AI-assisted output without provenance and intended-use review.
- Missing transitive open-source dependencies or required notices and credits.
- Assuming a contractor automatically transferred all rights in every territory.
- Publishing privacy notices that do not match actual SDKs, telemetry, retention, or sharing.
- Copying another game's ratings, declarations, tax treatment, or platform approval.
- Letting marketing claims outrun the approved product features and evidence.
- Deleting evidence after a complaint or incident without checking preservation duties.
- Failing to re-review when a provider, territory, mechanic, data field, or license version changes.
- Recording “legal approved” without naming the reviewer, scope, conditions, and decision date.

## Sources and Limitations

Sources: [Godot licensing](https://godotengine.org/license/), [Godot third-party notices](https://godotengine.org/license/third_party/), [Godot asset library](https://godotengine.org/asset-library/), [Steamworks rules and guidelines](https://partner.steamgames.com/doc/store/rules_and_guidelines), [Google Play policies](https://support.google.com/googleplay/android-developer/topic/9858052), and [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/). These are discovery starting points; this reference does not verify current terms or resolve jurisdiction-specific questions. **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.**

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Export & Deploy](12-godot-export-deploy.md)
- [Asset Pipeline](21-godot-asset-pipeline.md)
- [QA & Release Readiness](29-qa-release-readiness.md)
- [Launch & Storefront](30-launch-storefront-marketing-community.md)
- [Live Ops, Analytics & Monetization](31-live-ops-analytics-monetization.md)

## Verification Checklist

- [ ] Every shipped asset, dependency, service, and brand element has a provenance record and disposition.
- [ ] Licenses, receipts, contracts, and contributor assignments are preserved and matched to distributed versions.
- [ ] Required notices, credits, source offers, and modification markings are present and tested in the final build.
- [ ] Store declarations, ratings submissions, territory settings, and marketing claims have evidence and named approvers.
- [ ] Privacy documentation reflects actual data flows, SDKs, sharing, retention, and applicable request handling.
- [ ] Payments, taxes, refunds, subscriptions, and randomized rewards have qualified review where applicable.
- [ ] Open legal, privacy, tax, ratings, and platform-policy issues appear in the release gate with conditions and recheck dates.
- [ ] A complaint/takedown procedure preserves evidence and names response, remediation, and notification owners.
- [ ] Material changes to providers, assets, mechanics, data, territories, or licenses trigger re-review.
- [ ] Qualified-review outcomes are recorded by scope and date; no general guidance is presented as legal certification.
