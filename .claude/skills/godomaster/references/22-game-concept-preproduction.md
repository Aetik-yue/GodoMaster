---
name: godot-game-concept-preproduction
description: "Turn an indie game idea into a testable concept, scope boundary, and production brief. Use before committing to full production, when choosing between concepts, or when defining the player experience and first playable milestone."
---

# Game Concept and Preproduction

Convert a promising idea into a shared, falsifiable plan before investing in content production. Preproduction is not a longer pitch: it produces decisions, evidence, and constraints that programming, art, audio, and design can act on.

This reference is general indie-game guidance, not professional market or financial advice. Treat audience assumptions and sales expectations as hypotheses to test, not forecasts.

## Purpose and Exit Criteria

Preproduction is complete when the team can answer:

- Who is the intended player, and what experience are we promising?
- What is the core loop (核心循环), and why is it worth repeating?
- What is explicitly in and out of scope (范围)?
- What must be true for the concept to continue?
- What evidence will decide whether it continues, changes, or stops?

A polished concept document without these answers is not production-ready.

## Inputs

Collect the minimum context that changes the concept:

- **Creative seed:** genre, theme, mechanic, or player fantasy.
- **Experience goal:** the feeling or activity the player should remember.
- **Team constraints:** available roles, weekly time, tools, and Godot version.
- **Platform assumptions:** desktop, mobile, web, console, or web demo; input and performance constraints.
- **References:** two to five games or experiences used to describe specific qualities, not to copy content.
- **Known risks:** unproven mechanic, content volume, multiplayer, procedural generation, or novel technology.
- **Decision horizon:** the date or milestone at which the concept will be reviewed.

If a constraint is unknown, record it as an assumption with an owner and a validation date.

## Lifecycle Workflow

### 1. Frame the Player Promise

Write one sentence in this form:

> The player [does what] in [what situation] to experience [what result or feeling].

Examples of useful promises:

- “The player rebuilds a tiny shop between dungeon runs and feels attached to the people who visit it.”
- “The player conducts a failing space station through short, irreversible crises and feels responsible for every trade-off.”

Avoid genre-only promises such as “a fun action roguelike.” They do not identify the intended experience.

### 2. Define the Experience Pillars

Choose three or four pillars. Each pillar should guide a concrete decision and exclude something.

| Pillar | Design consequence | Deliberate exclusion |
|--------|-------------------|----------------------|
| Readable tension | enemies telegraph before commitment | hidden one-hit surprises |
| Low-friction mastery | quick restart, consistent controls | mandatory tutorial videos |
| Place over plot | environmental storytelling carries themes | long cutscenes |

A pillar that never changes a decision is decoration, not direction.

### 3. Sketch the Core Loop

Map the moment-to-moment loop and the longer progression loop separately.

```text
Moment-to-moment: perceive → choose → act → receive feedback → repeat
Longer loop: prepare → attempt → earn/learn → unlock or change → prepare
```

For each step, identify the player decision, the information available, and the feedback that makes the result legible. If a step has no meaningful choice or feedback, simplify it before adding systems.

### 4. Test the Fun Hypothesis Early

Build the smallest paper, tabletop, or Godot prototype that can challenge the central promise. Test the risky interaction, not the whole game.

Useful early tests include:

- one room with one enemy type and no progression;
- a single hand of cards against a simple opponent;
- a ten-second movement and interaction playground;
- a spreadsheet simulation of resource pressure and upgrade choices.

Ask players what they chose, what they expected, and what confused them. “I liked it” is weaker evidence than repeated voluntary play, improved understanding, or a specific moment of delight.

### 5. Establish Scope Boundaries

Separate the **minimum viable experience** from later possibilities.

- **Must have:** the systems required to deliver the promise.
- **Should have:** systems that strongly reinforce the promise but have a safe fallback.
- **Could have:** enhancements parked for later.
- **Won't have now:** explicit exclusions that prevent accidental expansion.

For every must-have system, estimate the simplest credible version. Include integration, testing, accessibility, localization readiness, and export setup; content is not the only cost.

### 6. Map Feasibility and Dependencies

Create a dependency sketch:

```text
player feel → encounter spaces → progression → content targets → production estimate
                                 ↘ UI/feedback → readability → tutorial → first-run experience
```

Record the highest-risk unknown for each discipline. A multiplayer concept needs a network ownership and latency test; a procedural RPG needs a generator evaluation method; a narrative game needs an authoring and localization pipeline test.

### 7. Run the Concept Gate

Review the concept against the experience pillars and constraints. Choose one decision:

- **Go:** the promise is credible and the first slice is defined.
- **Revise:** keep the promise but change mechanic, scope, platform, or presentation.
- **Pivot:** the interesting experience requires a different central loop.
- **Stop:** the evidence does not justify the next investment.

Record the evidence, owner, and next review date. Do not let “keep discussing” become an implicit fifth option.

## Deliverables

A preproduction package should contain:

1. **Concept brief:** player promise, pillars, references, platform, and differentiators.
2. **Core-loop map:** decisions, feedback, and progression rhythm.
3. **Scope contract:** must/should/could/won't-have list and exclusions.
4. **Assumption register:** uncertainty, risk, test, owner, and decision date.
5. **Prototype report:** question, method, observations, and implication.
6. **Gate decision:** go/revise/pivot/stop with rationale and next milestone.
7. **Handoff backlog:** the first implementation slice, acceptance criteria, and open questions.

## Cross-Functional Handoff

Preproduction hands different teams different contracts:

| Receiver | Required handoff | Acceptance signal |
|----------|------------------|-------------------|
| Game design | Pillars, loop, rules to test, scope exclusions | A testable design hypothesis exists |
| Programming | Risky mechanics, state/data needs, target Godot version | Technical questions have owners |
| Art/audio | Mood targets, readability needs, asset priorities | A bounded visual/audio test plan exists |
| Production | Dependencies, milestone, scope tiers | The next gate and stop conditions are agreed |
| UX/accessibility | First-run flow, input assumptions, readability risks | Support needs are part of scope |
| Publishing/marketing | One-sentence promise and evidence-backed hooks | Messaging does not outrun the game |

Use the same terminology across documents. If “vertical slice” means ten minutes to one team and the whole first act to another, resolve that before scheduling.

## Common Failure Modes

- **Genre camouflage:** a familiar label replaces a specific player promise.
- **Reference collage:** features from successful games are combined without testing their interaction.
- **Pillars as adjectives:** words such as “immersive” never influence scope or implementation.
- **Feature-led scope:** systems are accumulated because they seem easy, not because they serve the pillars.
- **Prototype theater:** a scripted demo looks convincing but hides the decisions and failure states of real play.
- **Premature content:** levels, characters, and cinematics are produced before the core loop is credible.
- **Assumption drift:** risks are discussed but never assigned, tested, or retired.
- **Audience fantasy:** a niche experience is assumed to appeal to everyone.
- **Unbounded ambition:** multiplayer, procedural content, and large narratives are accepted without dependency tests.
- **Silent stop:** the team keeps spending time because no decision gate was scheduled.

## Concept Brief Template

```markdown
# Concept Brief: [Working Title]

## Identity
- Working title:
- Concept owner:
- Version / date:
- Status: draft | testing | approved | parked | stopped

## Player Promise
- The player:
- In this situation:
- To experience:
- One-sentence pitch:

## Intended Player
- Primary player preference:
- Experience sought:
- Prior experience assumed:
- Accessibility and input considerations:

## Experience Pillars
1. [Pillar] — design consequence — deliberate exclusion
2. [Pillar] — design consequence — deliberate exclusion
3. [Pillar] — design consequence — deliberate exclusion

## Core Loop
- Moment-to-moment: [steps]
- Longer loop: [steps]
- Meaningful decisions:
- Feedback that makes outcomes readable:

## Platform and Constraints
- Target platforms / input methods:
- Godot version / renderer assumptions:
- Team roles and available time:
- Content and technical constraints:

## References
- [Reference] — quality we are studying:
- [Reference] — quality we are studying:
- What we will not copy:

## Differentiator
- Player-visible difference:
- Why it matters to the promise:
- Evidence or prototype that would support it:

## Scope
- Must have:
- Should have:
- Could have later:
- Won't have now:
- Minimum credible version of the riskiest system:

## Assumptions and Risks
| Assumption or risk | Test | Owner | Review date |
|-------------------|------|-------|-------------|
| [Item] | [Method] | [Name] | [Date] |

## Prototype Plan
- Question being tested:
- Smallest test:
- Target players:
| Observation method | Success signal | Stop signal |
|---------------------|----------------|-------------|
| [Method] | [Evidence] | [Evidence] |

## Gate Decision
- Decision: go | revise | pivot | stop
- Evidence:
- Rationale:
- Next milestone:
- Decision owner / date:

## Handoff
- First slice to build:
- Acceptance criteria:
- Open questions:
- Links to prototype evidence and decision log:
```

## Sources and Limitations

This workflow synthesizes common indie preproduction practices: experience pillars, core-loop definition, rapid prototyping, scope tiers, and evidence-based stage gates. No market size, revenue, or audience-demand claim is established here. The approach must be adapted to team size, genre, culture, and available playtesters; it does not replace legal, financial, or platform-compliance advice.

## Related References

- [Workflow & Versioning](00-workflow-and-versioning.md)
- [Godot Project Setup](01-godot-project-setup.md)
- [Godot Testing](17-godot-testing.md)
- [Game Design Balance](23-game-design-balance.md)
- [Prototyping & Vertical Slices](24-prototyping-vertical-slices.md)

## Verification Checklist

- [ ] The player promise names an activity and an intended experience, not only a genre.
- [ ] Three or four experience pillars each change a design decision and exclude something.
- [ ] The moment-to-moment and longer loops identify meaningful choices and readable feedback.
- [ ] The riskiest assumption has a small prototype or playtest method, an owner, and a review date.
- [ ] Must/should/could/won't-have scope boundaries are explicit and understood by the team.
- [ ] Platform, input, accessibility, Godot-version, and team-time assumptions are recorded.
- [ ] The concept gate has a scheduled go/revise/pivot/stop decision with evidence.
- [ ] Programming, art/audio, production, and publishing handoffs have bounded acceptance criteria.
- [ ] The concept brief links to evidence and avoids unsupported market or financial promises.
