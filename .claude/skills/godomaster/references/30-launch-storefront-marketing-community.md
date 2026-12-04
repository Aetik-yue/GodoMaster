---
name: godot-launch-storefront-marketing-community
description: "Coordinate a Godot game launch across storefronts, trailers, press and creators, wishlists, community channels, and release-day support. Use for launch planning, store listing production, campaign timing, and community handoff."
triggers:
  - "launch plan"
  - "storefront"
  - "steam"
  - "itch.io"
  - "trailer"
  - "wishlist"
  - "marketing"
  - "community"
  - "press kit"
---

# Godot Launch, Storefront, Marketing & Community

A launch is a coordinated product, store, audience, and support event. The goal is not a single announcement; it is a trustworthy promise that the shipped build can fulfill. This reference starts after a release candidate exists and runs through launch-week triage and retrospective.

## Scope and Boundaries

- Product readiness is owned by [QA & Release Readiness](29-qa-release-readiness.md). Store packaging and platform setup are covered by [Export & Deploy](12-godot-export-deploy.md).
- Do not announce a date until the critical path, external approvals, signing/account ownership, localization scope, and release-candidate confidence support it.
- Claims, endorsements, discounts, data collection, territory availability, and store requirements vary by platform and jurisdiction.
- **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.** Have counsel, privacy specialists, tax advisers, ratings specialists, and platform account owners validate applicable obligations before publication or sale.

## Lifecycle Workflow

### 1. Establish the Launch Brief

1. Define the player promise in one sentence: audience, experience, differentiation, and supported platforms/languages.
2. Choose the launch shape: simultaneous release, staged platform release, early access transition, or soft launch followed by a wider announcement.
3. Set measurable goals such as qualified wishlists, demo completion, press coverage, conversion, first-session completion, and support response time. Avoid vanity-only targets.
4. Confirm budget, channel owners, decision rights, timezone, and the single source of truth for dates and assets.
5. Identify dependencies outside the team: ratings review, account setup, localization QA, platform review, payment/tax setup, and rights clearance.

### 2. Prepare Store Pages and Product Assets

- Use accurate captures and footage from representative release-candidate builds; label pre-alpha/alpha footage when appropriate.
- Write short copy around concrete player actions rather than unsupported superlatives.
- Prepare platform-specific icons, capsule artwork, screenshots, trailers, captions, descriptions, feature bullets, and localized text.
- Validate aspect ratios, safe areas, text legibility at thumbnail size, audio levels, subtitle timing, and storefront compression.
- Keep one approved asset manifest with version, dimensions, locale, rights status, owner, and checksum.
- Check links, age-gate behavior, system requirements, controller support, language claims, and release-date timezone on the live staging page.

For Steam, wishlist and demo instrumentation should use the platform's supported tools where available. For itch.io, verify embed behavior and per-platform downloads. For mobile stores, verify store listings, test tracks, device-specific screenshots, and required disclosures against the current store documentation.

### 3. Sequence the Campaign

A practical sequence, adjusted for audience size:

| Window | Objective | Outputs |
|---------|-----------|---------|
| Foundation | Establish positioning and discoverability | Store page, trailer, capsule, press kit, analytics baseline |
| Discovery | Build qualified intent | Demo, creator outreach, short clips, wishlist campaign |
| Validation | Reduce purchase uncertainty | Feature clips, streamer build notes, FAQ, system requirements |
| Pre-launch | Convert intent and prepare support | Countdown, embargo list, final trailer, launch checklist |
| Launch week | Remove friction and amplify real feedback | Release notes, pinned known issues, creator coverage, rapid patches |
| Post-launch | Learn and sustain | Cohort review, content roadmap, sale/event plan, retrospective |

Maintain an outreach tracker with contact, relevance, embargo date, asset version, follow-up, and usage permission. Personalize creator and press pitches; do not buy fake engagement or imply independent editorial endorsement.

### 4. Run Community and Support Readiness

- Choose a primary community home and a moderation plan before opening additional channels.
- Publish behavior rules, escalation paths, privacy expectations, and a support contact that is actually monitored.
- Prepare macros/templates for installation, controller, save, crash, refund, account, and accessibility issues.
- Define severity language and route security, payment, harassment, and data incidents to the responsible owner immediately.
- Separate confirmed facts from rumors and estimates. A calm “investigating, next update at <time>” is better than an unsupported promise.
- Brief moderators on launch-day known issues, workaround safety, and topics requiring staff approval.
- Prepare a freeze window for risky changes during the first high-traffic period, with an exception path for critical fixes.

### 5. Execute Launch Day

1. Reconfirm the approved candidate hash and store submission status.
2. Verify live listings, prices, territories, release time, links, downloads, and sandbox-to-production commerce configuration.
3. Smoke-test the player path from each store: purchase/download, install, launch, core loop, and support access.
4. Publish release notes with new-player guidance and verified known issues.
5. Monitor store errors, startup failures, backend health, purchase failures, community sentiment, and support volume.
6. Hold a launch stand-up at agreed intervals; log decisions, incidents, owners, and next update times.
7. Avoid uncoordinated hotfixes. Route fixes through the release process and re-validate store artifacts.

### 6. Review and Sustain

- Compare results by platform, region, channel, locale, and acquisition cohort rather than only reporting totals.
- Separate launch-spike retention from durable retention; investigate where players stop progressing.
- Capture support themes, store review themes, creator feedback, and unexpected player behavior.
- Update positioning and store media only when claims remain accurate for the current build.
- Schedule post-launch content, sales, and community events against delivery capacity, not just the marketing calendar.
- Archive the final campaign results, spend, asset provenance, and lessons for the next release.

## Inputs

- Approved release candidate, launch window, target platforms, territories, price, and discount policy.
- Audience research, positioning, competitor set, channel history, and budget.
- Store account ownership, submission status, ratings dependencies, and localization scope.
- Approved brand assets, capture plan, trailer brief, music/footage rights, and press-kit contents.
- Community channels, moderation capacity, support tooling, macros, and escalation contacts.
- Analytics plan, campaign naming conventions, attribution limits, and consent requirements.
- Known issues, rollback constraints, and post-launch content commitments.

## Deliverables

- Launch brief with objectives, audience, dates, owners, budget, and success measures.
- Store readiness matrix and approved asset manifest by platform and locale.
- Campaign calendar, press/creator outreach tracker, and community content plan.
- Press kit with factual description, approved media, credits, contact, and usage terms.
- Launch-day runbook, support macros, incident routing, and status-update cadence.
- Measurement dashboard and launch retrospective with prioritized follow-up actions.

## Cross-Functional Handoff

| From | To | Handoff |
|------|----|---------|
| Production/Release owner | Marketing | Approved date range, candidate status, claims that are safe to make |
| QA | Marketing/Support | Verified features, supported configurations, known issues, workarounds |
| Art/UI/Localization | Storefront | Platform-sized assets, localized copy, QA evidence |
| Marketing | Engineering | Campaign tags, store links, attribution requirements, tracking changes |
| Backend/Commerce | Storefront | Environment configuration, price/product mapping, test receipts |
| Community/Support | Engineering | Reproducible launch issues grouped by build, device, and region |
| Legal/Rights/Privacy reviewers | Marketing | Approved claims, licenses, disclosures, and territory restrictions |
| Release owner | Live Ops | Live content calendar, service health, incident contacts, launch findings |

## Launch Plan Template

```markdown
# Launch Plan — <game> <version>

## Launch Contract
- Player promise: <one sentence>
- Audience / platforms / territories: <values>
- Launch shape and release time (with timezone): <values>
- Candidate hash / store build codes: <values>
- Goals and measurement source: <metrics>
- Budget / owners / decision authority: <values>

## Store and Asset Readiness
| Item | Platform/locale | Owner | Due | Status | Evidence |
|------|-----------------|-------|-----|--------|----------|
| Capsule/icon/screenshots | <values> | <name> | <date> | <status> | <link> |
| Trailer and captions | <values> | <name> | <date> | <status> | <link> |
| Listing copy and links | <values> | <name> | <date> | <status> | <link> |
| Ratings/disclosures/payment setup | <values> | <name> | <date> | <status> | <link> |

## Campaign Sequence
| Date/time | Channel/audience | Message/asset | Owner | CTA | Tracking |
|-----------|------------------|---------------|-------|-----|----------|
| <value> | <value> | <value> | <name> | <value> | <tag/link> |

## Launch-Day Operations
- Monitoring dashboard: <link>
- Stand-up cadence and incident channel: <values>
- Support/moderation coverage: <values>
- Known issues and approved response: <link>
- Hotfix/rollback authority: <name>
- Next player update deadline: <timestamp>

## Review
- Results by platform/channel/cohort: <link>
- Support and review themes: <summary>
- Follow-ups with owners and dates: <list>
```

## Common Failure Modes

- Announcing a fixed date before ratings, localization, signing, or platform review dependencies are understood.
- Marketing features that are unfinished, removed, misleading, or only shown in editor footage.
- Sending unversioned assets and publishing a trailer that does not match the launch build.
- Optimizing for impressions rather than qualified wishlists, demo engagement, and retention.
- Opening community channels without moderation, support coverage, or a crisis escalation path.
- Treating store review complaints as a communications problem when they are reproducible product defects.
- Running paid acquisition into a broken purchase, download, or onboarding path.
- Ignoring locale-specific copy, artwork, pricing display, and support readiness.
- Failing to capture launch evidence and decisions for the retrospective.

## Sources and Limitations

Sources: [Godot exporting](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html), [Steamworks documentation](https://partner.steamgames.com/doc/home), [itch.io documentation](https://itch.io/docs), [Google Play Console help](https://support.google.com/googleplay/android-developer/), and [App Store Connect help](https://developer.apple.com/help/app-store-connect/). These links are discovery starting points; no current campaign performance, fee, territory, or submission requirement is guaranteed by this reference. **Legal, privacy, tax, ratings, and platform-policy content is general guidance and requires qualified review.**

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Export & Deploy](12-godot-export-deploy.md)
- [File I/O & Persistence](14-godot-file-io.md)
- [Localization](19-godot-localization.md)
- [QA & Release Readiness](29-qa-release-readiness.md)
- [Live Ops, Analytics & Monetization](31-live-ops-analytics-monetization.md)
- [Legal, Rights & Compliance](32-legal-rights-compliance.md)

## Verification Checklist

- [ ] The launch brief names the audience, platforms, release window, owners, budget, and measurable goals.
- [ ] Every store asset is tied to an approved build or clearly labeled as pre-release footage.
- [ ] Icons, capsules, screenshots, trailers, captions, and localized copy meet each target's current specifications.
- [ ] Store links, prices, territories, release time, system requirements, and language claims were checked in context.
- [ ] Press/creator outreach has an owner, relevant contact list, embargo terms, and approved asset version.
- [ ] Community rules, moderation coverage, support macros, and escalation routes are ready before promotion.
- [ ] Launch-day monitoring covers store delivery, startup, backend health, commerce, and support volume.
- [ ] The hotfix and rollback decision path is agreed by release, engineering, and support owners.
- [ ] Analytics and campaign tracking distinguish channels and cohorts without collecting unnecessary personal data.
- [ ] Legal, privacy, tax, ratings, and platform-policy questions have named qualified reviewers and recorded outcomes.
