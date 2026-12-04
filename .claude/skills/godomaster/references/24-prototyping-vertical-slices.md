---
name: godot-prototyping-vertical-slices
description: "Plan and evaluate disposable prototypes and production-representative vertical slices. Use to test risky mechanics, prove an end-to-end game experience, validate a Godot pipeline, or decide whether a project is ready for full production."
---

# Prototyping and Vertical Slices

Use prototypes to answer questions cheaply and vertical slices (垂直切片) to prove that a bounded version of the complete game can work. They serve different decisions and should not share the same definition of “done.”

- **Prototype:** optimizes for learning speed; disposable unless explicitly promoted.
- **Vertical slice:** includes one representative start-to-finish segment at intended quality, through the real technical pipeline.
- **Horizontal slice:** covers a feature across the whole game but may not prove the full experience.

This reference is general indie-game guidance, not professional market or financial advice. It does not predict sales, funding, or schedule success.

## Define the Decision First

Before building, complete this sentence:

> We are testing [question] with [audience] using [smallest artifact], and we will choose [decision] based on [evidence] by [date].

If the team cannot name the decision, it is probably building features rather than reducing uncertainty.

## Inputs

- **Concept brief and pillars:** the experience the test must protect.
- **Risk register:** technical, design, content, usability, and production unknowns.
- **Target player:** who can provide meaningful feedback.
- **Platform and engine constraints:** Godot version, renderer, input, resolution, and export targets.
- **Quality target:** intended presentation and content standard, even if the slice is small.
- **Available capacity:** roles, hours, tools, existing assets, and review window.
- **Production definition:** what “ready for full production” means for this team.
- **Evidence plan:** metrics, observation method, logs, recordings, and consent where needed.

## Lifecycle Workflow

### 1. Select the Highest-Value Question

Rank risks by impact and uncertainty. Test the risks that could invalidate the concept or block production.

| Risk type | Example question | Cheap test |
|-----------|------------------|------------|
| Core mechanic | Is the central decision interesting for ten minutes? | Gray-box prototype |
| Technical | Can the required simulation scale on target hardware? | Stress scene |
| Content | Can the team produce this asset type at the required quality? | One finished asset |
| Experience | Does the full loop create the promised feeling? | Short vertical slice |
| Usability | Can new players understand the core action? | Unmoderated first-run test |
| Production | Can design changes move through code, content, build, and QA safely? | End-to-end pipeline rehearsal |

Do not choose a test only because it is easy to build. Choose the one whose answer changes the next decision.

### 2. Choose the Right Artifact

Use a **paper or tabletop prototype** for rules, economies, and decision structures.

Use a **gray-box prototype** for movement, spatial rules, combat feel, camera, and interaction. Basic shapes are enough when visual polish would bias feedback.

Use a **technical spike** for engine APIs, performance, import/export, networking, procedural generation, or uncertain third-party tools.

Use a **vertical slice** when the question concerns the combined experience: gameplay, presentation, audio, UI, progression, save/load, and production pipeline working together.

A vertical slice is not a collage of unrelated feature demos. It must contain a coherent segment with a beginning, meaningful play, and an ending or restart point.

### 3. Write a Test Charter

Define:

- question and hypothesis;
- explicit non-goals;
- target player profile;
- scenario and completion condition;
- metrics and qualitative questions;
- success, revise, and stop signals;
- time box and decision owner.

For a prototype, time-box the build and reserve time for observation. For a slice, reserve time for integration, content replacement, export, accessibility, and regression—not only feature work.

### 4. Build the Smallest End-to-End Path

For a vertical slice, implement the shortest path that demonstrates the real game:

```text
boot → title/first-run → core play → meaningful choice → consequence → completion → restart
```

Include the systems that define the intended experience:

- representative player actions and camera feel;
- at least one enemy, puzzle, encounter, or equivalent challenge appropriate to the genre;
- readable feedback, HUD, and essential menus;
- core progression or reward within the segment;
- intended-quality representative art and audio, not final volume;
- pause, restart, failure, and recovery behavior;
- save/load only if persistence is part of the intended loop;
- localization readiness and accessibility support where required;
- target-platform build and a repeatable export process.

Gray-box assets are appropriate in a prototype. In a vertical slice, enough final-quality representative content should exist to judge readability, mood, pacing, and production effort.

### 5. Instrument and Observe

Collect evidence appropriate to the question:

- build ID, device, resolution, renderer, and input method;
- completion, failure, restart, and quit points;
- time on task and time between meaningful decisions;
- choices, mistakes, recovery, and repeated attempts;
- frame time or other relevant technical measurements;
- first-run comprehension and confusion;
- short post-session interview notes.

Use telemetry only when it is proportionate and privacy-conscious. For small prototypes, direct observation and a short recording may be enough. Never let instrumentation delay the core test.

### 6. Test With the Intended Player

Use players who resemble the target audience. Developers are useful for finding broken flows but poor proxies for first-run clarity.

Ask:

- What did you think your goal was?
- What did you expect to happen before acting?
- What surprised or confused you?
- Why did you choose that option?
- When did you want to stop, continue, or restart?
- What moment best matched or contradicted the promised experience?

Do not teach the solution during the first attempt unless the test specifically concerns tutorial recovery. Record whether help was needed.

### 7. Evaluate Against the Charter

Compare evidence with the pre-declared signals. Separate results by player profile and note the sample size.

Choose one gate decision:

- **Promote:** the slice proves the experience and production approach; plan full production.
- **Revise and retest:** a specific, bounded issue remains; keep the same question where possible.
- **Pivot:** evidence supports a different core loop, presentation, or scope.
- **Stop:** the risk is unacceptable, the team cannot support the scope, or the experience is not credible.

Do not redefine success after seeing the results. If the charter was wrong, document that separately from the outcome.

### 8. Plan the Transition to Production

A promoted slice should leave behind reusable decisions and infrastructure:

- scene, script, resource, and naming conventions;
- authoritative data and content ownership;
- input, UI, audio, save, and test patterns;
- import/export and build steps;
- definition of done for a feature and a content asset;
- known technical debt with owners and remediation dates;
- production backlog derived from the slice, not from the prototype wishlist.

Promote code selectively. Prototype shortcuts are acceptable learning tools but dangerous foundations when hidden in production systems.

## Deliverables

- **Test charter:** question, hypothesis, non-goals, audience, signals, and decision date.
- **Scope contract:** included path, exclusions, quality target, and time box.
- **Build manifest:** build ID, Godot version, renderer, platforms, content version, and known issues.
- **Evidence pack:** notes, metrics, logs, screenshots or recordings, and test conditions.
- **Evaluation report:** observed results, interpretation, limitations, and gate decision.
- **Production handoff:** reusable patterns, debt, backlog, ownership, and definition of done.
- **Archive or cleanup decision:** what to retain, refactor, quarantine, or delete.

## Cross-Functional Handoff

| Receiver | Required handoff | Acceptance signal |
|----------|------------------|-------------------|
| Design | Tested loop, rule changes, unresolved experience questions | Updated GDD and scope |
| Programming | Working integration, performance data, shortcuts and debt | Owner and remediation plan per issue |
| Art/audio | Representative final-quality assets and production effort | Asset pipeline and quality bar understood |
| UI/UX | First-run flow, readability evidence, accessibility gaps | Prioritized usability fixes |
| QA | Build manifest, test scenarios, known issues | Repeatable regression coverage |
| Production | Gate decision, remaining risks, backlog, capacity assumptions | Production definition and next gate agreed |
| Publishing/marketing | Accurate capture material and claims | Messaging matches demonstrated content |

A screenshot is not evidence of gameplay quality, and a clean launch is not evidence that the loop works. Handoff should link observations to the exact build and conditions.

## Common Failure Modes

- **Prototype promotion by accident:** throwaway code becomes the production foundation without review.
- **Demo theater:** a scripted sequence hides failure, restart, and real player decisions.
- **Feature museum:** disconnected systems demonstrate breadth but not a complete experience.
- **Polish before uncertainty:** final art is applied before the core interaction is credible.
- **Endless gray box:** a slice never establishes the intended quality bar.
- **Vertical slice too large:** the segment becomes a full act and misses its review window.
- **No end state:** players cannot finish, fail, or restart cleanly.
- **Developer-only testing:** the team validates familiarity rather than first-run understanding.
- **Missing production pipeline:** content works in the editor but not in repeatable builds or target exports.
- **Metrics without questions:** telemetry is collected but no decision rule exists.
- **Scope creep during test:** new features invalidate comparison with the original charter.
- **Debt without ownership:** known shortcuts remain undocumented and block later work.

## Vertical-Slice Report Template

```markdown
# Vertical-Slice Report: [Title / Segment]

## Control
- Report owner:
- Date:
- Build ID / commit:
- Godot version / renderer:
- Platform, device, resolution, input:
- Content and data version:
- Status: revise | retest | promote | pivot | stop

## Charter
- Question being tested:
- Hypothesis:
- Target player:
- Decision this report supports:
- Non-goals:
- Time box and actual duration:

## Slice Definition
- Segment and player goal:
- Start condition:
- End condition:
- Representative systems included:
- Presentation quality target:
- Excluded systems and why:
- Accessibility and localization scope:

## Experience Path
- Boot / first run:
- Core play:
- Meaningful choice:
- Consequence / reward:
- Completion / failure / restart:

## Evidence
| Method | Conditions / participants | Observation | Interpretation |
|--------|--------------------------|-------------|---------------|
| [Playtest / telemetry / profile] | [Build + setup] | [Fact] | [Hypothesis] |

## Results Against Signals
| Signal | Target | Observed | Met? | Confidence / limitation |
|--------|--------|----------|------|-------------------------|
| [Signal] | [Target] | [Result] | [Yes / No / Mixed] | [Reason] |

## Technical Validation
- Checks actually run:
- Performance conditions and measurements:
- Export / target-device result:
- Save, restart, pause, and recovery result:
- Errors or unverified behavior:

## What Worked
- [Evidence-backed observation]

## What Did Not Work
- [Evidence-backed observation]

## Remaining Risks
| Risk | Impact | Next test or mitigation | Owner | Date |
|------|--------|------------------------|-------|------|
| [Risk] | [Impact] | [Action] | [Name] | [Date] |

## Gate Decision
- Decision: revise | retest | promote | pivot | stop
- Rationale:
- Evidence that would change the decision:
- Decision owner / date:

## Production Handoff
- Reusable scenes, systems, data, and assets:
- Technical shortcuts and debt:
- Definition of done:
- Next backlog items:
- Documentation and evidence links:
- Archive / refactor / delete decisions:
```

## Sources and Limitations

This guidance synthesizes common prototype, technical-spike, vertical-slice, playtest, and production-gate practices. It does not prescribe a universal slice length or guarantee that a successful slice predicts commercial performance. Evidence quality depends on participant fit, sample size, build consistency, and measurement discipline. Legal, privacy, accessibility-certification, platform, and financial requirements need separate review.

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Game Concept & Preproduction](22-game-concept-preproduction.md)
- [Game Design Balance](23-game-design-balance.md)
- [Godot Testing](17-godot-testing.md)
- [Godot Export & Deploy](12-godot-export-deploy.md)
- [Godot Performance](13-godot-performance.md)

## Verification Checklist

- [ ] The test charter names the question, decision, audience, evidence, and review date.
- [ ] The prototype or slice is the smallest artifact capable of answering that question.
- [ ] The slice has a coherent start, meaningful play, consequence, and completion or restart path.
- [ ] Representative content meets the stated quality bar and tests the real asset pipeline.
- [ ] Godot version, build ID, platform, renderer, input, and test conditions are recorded.
- [ ] First-run, failure, pause, restart, accessibility, and localization readiness were checked where in scope.
- [ ] Target export and relevant performance checks were actually run or clearly marked “not run.”
- [ ] Player observations are separated from interpretation and linked to the exact build.
- [ ] The gate decision follows pre-declared signals and records a rationale and owner.
- [ ] Production handoff distinguishes reusable work from prototype shortcuts and owned technical debt.
