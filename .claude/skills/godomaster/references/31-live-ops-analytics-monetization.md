---
name: godot-live-ops-analytics-monetization
description: "Operate a live Godot game with versioned content, analytics, segmentation, economy design, purchases, experimentation, and incident response. Use for seasonal events, remote configuration, player retention work, monetization, and post-launch operations."
triggers:
  - "live ops"
  - "analytics"
  - "telemetry"
  - "monetization"
  - "in-app purchases"
  - "remote config"
  - "economy"
  - "retention"
  - "experiment"
---

# Godot Live Ops, Analytics & Monetization

Live operations turn post-launch changes into a measured, reversible service. The discipline is to version content, observe player behavior responsibly, protect progression and payments, and stop experiments that harm players or the business.

## Scope and Boundaries

- This is an operational and product reference, not a payment, advertising, gambling, privacy, or tax compliance manual.
- Do not place secrets in exported client builds or client-side configuration. Remote configuration is delivery, not authority; the server remains authoritative for entitlements, purchases, rewards, and competitive state.
- Analytics collection must be purpose-limited, disclosed, minimized, and configurable for applicable consent and retention requirements.
- **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.** Loot-box mechanics, randomized rewards, ads, subscriptions, minors, cross-border sales, refunds, and store billing rules require specialist and platform review before launch.

## Lifecycle Workflow

### 1. Establish the Operating Model

1. Name owners for live content, backend, analytics, economy, support, incident response, and release approval.
2. Define service objectives: availability, error rate, event freshness, payment success, and support response.
3. Create environments for development, staging, and production with separate credentials and data.
4. Set a content calendar with lead time for implementation, QA, localization, rights review, rollout, and rollback.
5. Agree on change windows, code-freeze periods, and emergency-change authority.

### 2. Instrument the Player Journey

Use a small event dictionary with a schema version, event name, timestamp, anonymous player/session identifier where appropriate, platform, app version, content version, locale, and relevant non-sensitive properties.

| Journey stage | Example events | Useful measures |
|---------------|----------------|-----------------|
| Acquisition/install | install_attributed, first_launch | Install-to-first-play conversion |
| Onboarding | tutorial_started, tutorial_step_completed | Step drop-off, completion time |
| Core loop | session_started, match_started, match_completed | Session length, completion, failure |
| Progression | level_completed, reward_granted | Milestone reach, stuck points |
| Economy | currency_earned, currency_spent | Sources/sinks, inflation, scarcity |
| Commerce | store_viewed, purchase_started, purchase_verified | Funnel, failure reason, net revenue |
| Reliability | crash, backend_timeout, save_migration_failed | Error rate and affected cohorts |
| Community/support | help_opened, issue_reported | Self-service success, issue themes |

Implementation rules:

- Generate events at meaningful state transitions; do not infer purchase success from a button press.
- Use stable IDs and controlled enums; cap string lengths and reject unknown high-cardinality properties.
- Separate client-observed facts from server-verified transactions and rewards.
- Queue offline events with bounded storage, idempotency keys, and replay behavior that cannot duplicate grants.
- Test missing events, duplicate delivery, clock skew, delayed uploads, and backend rejection.
- Never send passwords, tokens, raw receipts, free-form chat, or unnecessary personal data into analytics.

### 3. Design the Content Pipeline

- Store events, offers, rewards, and tuning data outside the binary where practical.
- Give every configuration a schema, version, validation rules, owner, and rollback artifact.
- Stage changes with test accounts and representative save states before production.
- Use eligibility flags and percentage rollouts; preserve deterministic evaluation for a player during an experiment.
- Define defaults so an older client or unavailable config service fails safely.
- Monitor a content-specific health view: uptake, errors, completion, economy impact, and support contacts.
- Retire expired content explicitly; do not let seasonal flags accumulate indefinitely.

For competitive or economy-sensitive values, compute or validate results on the backend. Client configuration may control presentation, but it must not be trusted to grant currency, unlock paid items, or determine authoritative scores.

### 4. Build and Validate Monetization

1. Map each product to a stable product ID, platform SKU, entitlement, price tier, and display locale.
2. Test sandbox purchase, cancellation, pending payment, failure, restore, refund, revocation, and account switching.
3. Verify purchases server-side using platform-supported receipt validation; make grant operations idempotent.
4. Keep an append-only transaction ledger with provider references, timestamps, product, amount, currency, tax handling fields where applicable, and entitlement state.
5. Reconcile provider reports, storefront totals, internal grants, and support adjustments.
6. Present prices, renewal terms, virtual-currency limitations, and refund routes as required by the platform and qualified reviewers.
7. Evaluate randomized or premium reward mechanics separately for fairness, disclosures, territorial restrictions, and ratings impact.

Measure net revenue rather than gross receipts alone: account for refunds, taxes, platform fees, discounts, chargebacks, acquisition costs, and live-ops servicing cost where relevant. Let finance validate definitions and treatment.

### 5. Analyze Cohorts and Run Experiments

- Define retention, conversion, and engagement precisely; document denominator, timezone, cohort maturity, and exclusions.
- Segment by platform, acquisition channel, app version, locale, and progression state without collecting unnecessary sensitive attributes.
- Compare like with like: separate new players from returning players and organic from paid acquisition.
- Write an experiment hypothesis, primary metric, guardrails, audience, duration, sample expectation, and stop rules before launch.
- Check instrumentation quality and assignment balance before interpreting outcomes.
- Use holdouts or staggered rollouts where practical; do not call a before/after change causal when seasonality or another update explains it.
- Roll back on guardrail breaches such as payment failure, progression loss, crashes, or severe complaints.

### 6. Operate and Improve

1. Review daily launch/incident health, then weekly cohort, content, economy, and commerce performance.
2. Triage anomalies by version, platform, region, content ID, and backend release.
3. Disable faulty content or offers first; deploy a client patch only when necessary.
4. Communicate outages and compensation clearly; log every manual grant for reconciliation.
5. Publish an internal post-incident review with timeline, impact, root cause, detection gap, and owned prevention work.
6. Feed findings into the next content calendar and engineering backlog.

## Inputs

- Service objectives, on-call ownership, environments, incident channels, and change windows.
- Approved event dictionary, identity model, consent behavior, retention policy, and data-access roles.
- Product catalog, entitlement model, receipt-validation design, and reconciliation reports.
- Current economy sources/sinks, progression curves, reward tables, and content dependencies.
- Platform capabilities, store test accounts, backend SLAs, and localization capacity.
- Experiment infrastructure, guardrail metrics, and documented analysis definitions.
- Rights, privacy, tax, ratings, and platform-policy reviews for proposed mechanics.

## Deliverables

- Live-ops calendar with owners, dependencies, rollout stages, and rollback plans.
- Versioned event dictionary, data-flow map, QA cases, and access/retention rules.
- Content configuration schema, validation report, feature flags, and emergency kill switches.
- Product/entitlement catalog, transaction ledger, and reconciliation procedure.
- Cohort dashboard with metric definitions and known attribution limitations.
- Experiment briefs with hypotheses, guardrails, decisions, and archived results.
- Incident runbooks, compensation log, and post-incident action register.

## Cross-Functional Handoff

| From | To | Handoff |
|------|----|---------|
| Product/Live Ops | Engineering | Event/content schemas, acceptance criteria, rollout and rollback requirements |
| Engineering | QA/Data | Test hooks, versioning, idempotency behavior, known telemetry gaps |
| Data | Product/Economy | Validated cohorts, funnel losses, economy effects, uncertainty |
| Commerce/Backend | Finance/Support | Verified transactions, refunds, reconciliation exceptions, grant history |
| QA | Live Ops | Content/config validation, purchase tests, failure-path evidence |
| Support/Community | Live Ops/Engineering | Issue clusters, compensation needs, player-facing explanations |
| Privacy/Legal/Tax/Platform reviewers | Product | Approved data uses, mechanics, disclosures, territories, and billing treatment |
| Release owner | Community | Player-facing notes, downtime, compensation, and follow-up timing |

## Live-Ops Plan Template

```markdown
# Live-Ops Plan — <game> <period> <content/version>

## Objective and Ownership
- Player problem / business goal: <text>
- Owner / approver / on-call contact: <values>
- Environment and release window: <values>
- Success metric / baseline / target: <values>
- Guardrails and stop thresholds: <values>

## Content and Configuration
- Content/config ID and schema version: <values>
- Eligibility and rollout stages: <values>
- Dependencies and minimum client version: <values>
- Default/offline behavior: <text>
- Validation evidence: <link>
- Kill switch / rollback artifact: <value>

## Measurement
| Event/metric | Definition and denominator | Source | Dashboard |
|-------------|---------------------------|--------|-----------|
| <value> | <value> | <client/server> | <link> |

## Commerce and Rights Checks
- Products/entitlements/receipt validation: <link or n/a>
- Reconciliation owner and cadence: <values>
- Privacy/consent/retention review: <outcome/link>
- Random rewards, ads, tax, ratings, and platform review: <outcome/link or n/a>

## Operations
- Monitoring and alerts: <values>
- Support macros and escalation: <link>
- Compensation rules and approval: <text>
- Rollback triggers and decision owner: <values>
- Review date and retrospective owner: <values>
```

## Common Failure Modes

- Trusting client-side currency, unlocks, scores, or purchase callbacks.
- Granting entitlements twice after retries, offline replay, or duplicate platform callbacks.
- Shipping configuration without a schema, staged test, default, or kill switch.
- Comparing cohorts with different maturity, platforms, acquisition mix, or app versions.
- Optimizing revenue while ignoring refunds, complaints, progression loss, or retention guardrails.
- Collecting free-form or identifying data “just in case” and retaining it indefinitely.
- Manual compensation without an audit trail or reconciliation.
- Treating remote configuration as a substitute for backend authority or security review.
- Launching randomized rewards, subscriptions, or regional pricing without qualified review.

## Sources and Limitations

Sources: [Godot HTTPRequest](https://docs.godotengine.org/en/stable/classes/class_httprequest.html), [Godot JSON](https://docs.godotengine.org/en/stable/classes/class_json.html), [Apple receipt validation](https://developer.apple.com/documentation/appstoreserverapi), [Google Play Billing](https://developer.android.com/google/play/billing), and applicable data-protection authority guidance. These sources describe technical and policy starting points, not legal conclusions or guaranteed vendor behavior. **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.**

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Export & Deploy](12-godot-export-deploy.md)
- [File I/O & Persistence](14-godot-file-io.md)
- [Networking](16-godot-networking.md)
- [Testing](17-godot-testing.md)
- [Localization](19-godot-localization.md)
- [QA & Release Readiness](29-qa-release-readiness.md)
- [Launch & Storefront](30-launch-storefront-marketing-community.md)
- [Legal, Rights & Compliance](32-legal-rights-compliance.md)

## Verification Checklist

- [ ] Live content and configuration have owners, schema versions, validation, staged rollout, and rollback artifacts.
- [ ] The event dictionary defines stable names, allowed properties, identities, timestamps, and version fields.
- [ ] Telemetry excludes secrets and unnecessary personal data and has tested consent, retention, and access controls.
- [ ] Offline, duplicate, delayed, and rejected events cannot corrupt metrics or duplicate rewards.
- [ ] Purchases are verified server-side and entitlement grants are idempotent and auditable.
- [ ] Refund, revocation, account switching, restore, and reconciliation paths were exercised where applicable.
- [ ] Cohort metrics have documented denominators, maturity windows, exclusions, and attribution limits.
- [ ] Experiments have a hypothesis, primary metric, guardrails, assignment checks, and stop rules.
- [ ] Alerts, kill switches, incident ownership, compensation approval, and post-incident reviews are in place.
- [ ] Legal, privacy, tax, ratings, and platform-policy questions for live mechanics have qualified review recorded before release.
