---
name: godot-ux-accessibility
description: "Design and audit playable Godot user experiences for clarity, input flexibility, readability, and accessibility. Use when reviewing menus, HUD, onboarding, game feedback, remapping, subtitles, or barriers across player abilities."
---

# UX and Accessibility

Accessible UX is a production requirement, not a final settings screen. Use the loop **define player needs → map journeys → implement alternatives → audit in context → verify with players → prevent regressions**.

## Scope Boundary

This reference covers experience criteria, accessibility planning, audit methods, severity, evidence, and remediation. It does not reproduce Control-node APIs or accessibility-platform certification rules.

Use these companions for implementation:

- [UI Design](09-godot-ui-design.md): layouts, themes, focus, menus, and HUD.
- [Input System](11-godot-input-system.md): actions, remapping, and device support.
- [Localization](19-godot-localization.md): text expansion, scripts, locale switching, and RTL.
- [Audio](10-godot-audio.md): buses, captions-related playback behavior, and mix controls.
- [Testing](17-godot-testing.md): repeatable UI and integration checks.

## Inputs

- **Supported experience:** target platforms, resolutions, input devices, languages, and play sessions.
- **Player needs:** intended audience and known barriers; avoid assuming one “average” player.
- **Core journeys:** startup, navigation, onboarding, gameplay, failure, pause, settings, save/load, and completion.
- **Visual system:** typography, color, iconography, motion, contrast, and camera behavior.
- **Audio and text plan:** mandatory sound cues, dialogue, subtitles, transcripts, and language coverage.
- **Constraints:** engine version, third-party UI/addons, platform accessibility capabilities, and review resources.

If no formal standard is selected, use **WCAG 2.2 AA** as a planning baseline for applicable interface criteria while recognizing that game-specific mechanics require additional evaluation.

## Lifecycle Workflow

### 1. Set the Accessibility Contract

1. Define supported inputs and whether simultaneous play, single-button play, or hold-toggle alternatives are required.
2. Set text scaling, subtitle, contrast, motion, camera shake, and flashing commitments.
3. Identify information that must remain perceivable through more than one channel.
4. Record exclusions with rationale and a remediation decision; do not hide them in a generic disclaimer.
5. Assign an accessibility owner and a reviewer independent of implementation.

**Exit gate:** requirements are testable and included in acceptance criteria before UI polish.

### 2. Map Player Journeys and Barriers

For each mandatory journey, document:

- the player's goal and starting context;
- required perception, cognition, motor action, and timing;
- visual, auditory, textual, and haptic feedback;
- failure and recovery paths;
- settings or alternatives available before the barrier occurs.

Pay special attention to first-run setup, irreversible choices, timed dialogue, quick-time events, inventory sorting, save confirmation, and menu exit. Accessibility cannot repair information that is withheld until after the decision.

### 3. Prototype Inclusive Alternatives

- Build readable default typography and controls before decorative styling.
- Separate mandatory information from color, sound, icon shape, or animation alone.
- Provide settings at the point of need and expose their effect immediately.
- Test text scaling and locale expansion with real container layouts.
- Make focus order predictable for keyboard and gamepad; restore focus after overlays close.
- Support hold/toggle alternatives and adjustable timing where precision or speed creates barriers.
- Ensure subtitles identify speakers and relevant non-speech sounds when needed.

Prototype with the most constrained supported viewport and input first, then expand.

### 4. Audit in Context

Run both automated checks and manual journeys:

- **Static review:** contrast pairs, target sizes, font sizes, default settings, hard-coded strings, and missing labels.
- **Keyboard/gamepad review:** reachability, focus visibility, traps, order, confirmation, and return paths.
- **Pointer/touch review:** target spacing, drag alternatives, hover dependence, and gesture requirements.
- **Visual review:** text scaling, localization expansion, color independence, flashing, camera motion, and busy backgrounds.
- **Audio/text review:** caption completeness, timing, speaker identity, mixing options, and visual alternatives to mandatory cues.
- **Cognitive review:** consistency, error prevention, onboarding, pause/retry, and understandable feedback.
- **Runtime review:** settings persistence, overlay behavior, scene transitions, and platform input edge cases.

Automated checks cannot determine whether feedback is meaningful, whether a challenge is fair, or whether a journey is understandable.

### 5. Record Findings and Remediate

For each finding, capture the journey, reproduction steps, affected players, evidence, severity, owner, and acceptance test. Prefer fixing the shared component or system when the same barrier appears in multiple screens.

Suggested severity:

- **Blocker:** a mandatory journey cannot be completed by supported players.
- **High:** completion is possible only through substantial difficulty, assistance, or a harmful setting.
- **Medium:** significant confusion or discomfort with a limited workaround.
- **Low:** localized polish issue with minor impact.

A workaround does not automatically close a finding; document whether it is acceptable and why.

### 6. Verify and Prevent Regression

Re-test the complete journey after remediation, including settings changes and scene reloads. Add stable checks for focus order, text expansion, default captions, binding conflicts, and settings persistence. Include manual accessibility passes in release readiness because most experiential barriers are not captured by unit tests.

## Deliverables

- **Accessibility contract:** supported needs, inputs, settings, standards baseline, and exclusions.
- **Journey map:** goals, barriers, alternatives, failure recovery, and acceptance criteria.
- **UX/accessibility audit:** reproducible findings with evidence, severity, owner, and target milestone.
- **Remediation record:** changed systems, verification result, residual risk, and reviewer.
- **Player test summary:** tasks, observed barriers, participant context, and prioritized actions.
- **Release statement:** verified features, known limitations, and how players can report problems.

## UX and Accessibility Audit Template

```markdown
# UX / Accessibility Audit — <Build / Journey>

## Context
- Build / commit:
- Engine / platform / device:
- Resolution / scaling / locale:
- Input methods:
- Settings profile: <default / large text / reduced motion / captions / remapped>
- Auditor / date:
- Standard or project criteria:

## Journey Under Review
- Player goal:
- Entry point:
- Success condition:
- Mandatory perception / action / timing:
- Failure and recovery path:

## Findings
| ID | Journey / screen | Barrier and reproduction | Affected players | Severity | Evidence | Owner | Target |
|----|-----------------|-------------------------|-----------------|----------|----------|-------|--------|
| <id> | <location> | <steps + expected/actual> | <group> | <level> | <capture/log> | <name> | <date> |

## Criteria Review
- [ ] Keyboard and gamepad can reach and operate all required actions.
- [ ] Focus is visible, ordered, trapped only when intended, and restored after overlays.
- [ ] Essential information is not conveyed by color, sound, shape, or motion alone.
- [ ] Text remains readable at supported scaling, locales, and viewport sizes.
- [ ] Timing, holds, repeated inputs, and precision demands have suitable alternatives.
- [ ] Captions, speaker labels, transcripts, and visual sound alternatives are available as required.
- [ ] Settings are discoverable, reversible, persistent, and effective in the current context.
- [ ] Errors, confirmations, progress, and recovery instructions are understandable.

## Remediation and Retest
- Finding ID:
- Change made:
- Acceptance test:
- Retest environment and result:
- Residual limitation / waiver:
- Reviewer sign-off:
```

## Cross-Functional Handoff

| From → To | Handoff | Acceptance condition |
|-----------|---------|----------------------|
| Design → Engineering | Journey states, focus rules, and accessibility criteria | Required alternatives and failure states are specified |
| Engineering → UX/QA | Testable build and settings matrix | Review can reproduce supported input and display conditions |
| UX/QA → Owners | Evidence-backed findings | Severity, player impact, and acceptance tests are clear |
| Localization → UX | Expanded strings, RTL samples, and glyph coverage | Layout review uses realistic content |
| Audio/narrative → UX | Cue inventory and caption/transcript plan | Mandatory information has equivalent presentation |
| QA → Production | Regression and residual-risk summary | Release statement matches verified behavior |
| Production → Support/release | Known limitations and feedback route | Player-facing claims are accurate |

## Common Failure Modes

- **Settings without defaults:** accessibility options exist but mandatory barriers remain enabled initially.
- **Color-only feedback:** health teams, objective states, or interactable outlines disappear for color-blind players.
- **Sound-only information:** essential cues have no caption, visual, or haptic equivalent.
- **Keyboard as an afterthought:** menus look complete but focus order, traps, or restoration are broken.
- **Text scaling as a screenshot test:** long translations and runtime values clip or overlap.
- **Hover-only actions:** pointer precision or hover hides required functionality from touch and keyboard players.
- **Unfair timing:** dialogue, prompts, combos, or hold actions offer no suitable adjustment.
- **Audit without evidence:** “accessible” is claimed from a checklist rather than observed journeys.
- **Automation overconfidence:** contrast or lint results are mistaken for complete usability validation.

## Related References

- [UI Design](09-godot-ui-design.md)
- [Input System](11-godot-input-system.md)
- [Godot Localization](19-godot-localization.md)
- [Godot Audio](10-godot-audio.md)
- [Godot Testing](17-godot-testing.md)
- [Production Management and Scope Control](25-production-management-scope.md)

## Sources and Limitations

Uses WCAG 2.2 concepts as a planning baseline for applicable interface criteria, combined with game-specific usability practice and GodoMaster implementation references. WCAG conformance alone does not establish that a game is fully accessible, and this document is not legal advice or platform certification. Validate claims with manual playtesting and, where possible, players with relevant disabilities.

## Verification Checklist

- [ ] Accessibility requirements and supported inputs were agreed before implementation.
- [ ] Every mandatory journey has documented perception, action, timing, and recovery criteria.
- [ ] Keyboard and gamepad users can complete required journeys without focus traps or hidden actions.
- [ ] Essential information has non-color, non-audio, and non-motion equivalents where applicable.
- [ ] Text scaling, long translations, supported scripts, and constrained viewports were tested in context.
- [ ] Captions, speaker labels, transcripts, and sound alternatives were verified against the cue inventory.
- [ ] Timing, hold, precision, and remapping alternatives were tested with actual gameplay states.
- [ ] Settings are discoverable, reversible, persistent, and effective after scene changes or restart.
- [ ] Findings include evidence, severity, owner, and a passing acceptance test after remediation.
- [ ] Release notes accurately state verified accessibility features and remaining limitations.
