---
name: godot-art-audio-narrative-production
description: "Produce coherent Godot game art, audio, and narrative through briefs, asset inventories, review gates, localization, and implementation handoff. Use when planning visual style, content variants, dialogue, music, SFX, or cross-disciplinary acceptance."
---

# Art, Audio, and Narrative Production

Treat art, audio, and narrative as one player-experience system: **brief → source production → technical preparation → engine integration → review → acceptance**. Each discipline owns craft quality; engineering owns safe integration; production owns dependencies and release completeness.

## Scope Boundary

This reference covers creative direction, content inventories, asset conventions, narrative structure, audio intent, review evidence, and handoff. It deliberately avoids duplicating API guidance:

- UI composition and theming: [UI Design](09-godot-ui-design.md).
- Audio nodes, buses, playback, and mixing APIs: [Audio](10-godot-audio.md).
- Import mechanics and custom importers: [Asset Pipeline](21-godot-asset-pipeline.md).
- Animation authoring: [Animation](08-godot-animation.md).
- Localization mechanics: [Localization](19-godot-localization.md).

## Inputs

- **Experience brief:** audience, pillars, tone, content rating, references, and anti-references.
- **Technical envelope:** engine version, 2D/3D, renderer, target resolution, color pipeline, device limits, and input methods.
- **Content map:** characters, locations, UI states, narrative beats, languages, and reusable variants.
- **Production constraints:** budget, review capacity, external artists/writers/composers, and licensing needs.
- **Accessibility commitments:** subtitle defaults, text scaling, color-independent cues, motion reduction, and audio alternatives.
- **Integration contract:** folders, naming, IDs, source formats, import presets, and review build location.

Use **美术 (art)**, **音效 (sound effects)**, and **叙事 (narrative)** in briefs when they help a bilingual team distinguish craft ownership from engine implementation.

## Lifecycle Workflow

### 1. Establish Direction

1. Create a compact art bible: silhouette, palette, value structure, texture language, lighting, and motion principles.
2. Define the audio identity: instrumentation, sound palette, dynamic range intent, silence policy, and recurrence motifs.
3. Define the narrative contract: perspective, tense, themes, character voice, knowledge boundaries, and choice consequences.
4. Agree on shared references and explicit anti-references to prevent contradictory interpretations.
5. Set accessibility and localization requirements before final style decisions.

**Exit gate:** reviewers can reject work against shared criteria rather than personal taste alone.

### 2. Build the Content Inventory

Assign every deliverable a stable content ID independent of its display name or filename. Record owner, discipline, dependencies, variants, source status, runtime status, and acceptance state.

Prioritize:

1. content required to prove the core loop;
2. high-frequency or high-visibility content;
3. reusable families and templates;
4. optional variations and decorative content.

Define families early: one approved character, prop, UI panel, music cue, or dialogue layout should establish the pattern for related work.

### 3. Brief and Prototype

- Pair a written brief with a reference image, rough sketch, timing map, or narrative outline.
- Specify emotion, function, audience, constraints, deliverable formats, and what not to do.
- Create a small representative prototype before producing a full batch.
- Test risky assumptions: font glyph coverage, transparent texture filtering, mesh scale, music loop seams, subtitle length, or voice performance.
- Review the prototype in the target scene, not only in an external content tool.

**Exit gate:** the prototype establishes visual, audible, and technical acceptance criteria.

### 4. Produce Source Assets

- Work from approved briefs; keep source files in a designated source area outside runtime imports.
- Preserve editable originals, layer/group structure, project files, licenses, and attribution.
- Maintain a manifest linking content ID, source path, export path, revision, and owner.
- Use placeholders with explicit labels; never let temporary assets appear final by accident.
- Track variants systematically: states, directions, resolutions, locales, intensities, and accessibility alternatives.

### 5. Prepare and Integrate

- Export to the agreed format and naming convention; validate dimensions, duration, sample rate, color space, and orientation.
- Apply reviewed import presets rather than relying on editor defaults.
- Integrate through stable IDs and declared paths; avoid hard-coded absolute paths.
- Bind narrative content to data and localization keys rather than embedding player-facing strings in scene code.
- Wire audio intent to the agreed bus and priority rules; verify overlap, ducking, interruption, and pause behavior.
- Connect subtitles, text alternatives, and reduced-motion variants to the same content state as their primary presentation.

### 6. Review and Accept

Review in layers:

1. **Craft:** does it match the approved direction and communicate the intended emotion?
2. **Technical:** does it import, load, play, animate, and fit within budgets?
3. **Context:** does it work in the actual camera, lighting, mix, layout, and gameplay state?
4. **Accessibility and localization:** can players perceive and understand it across supported settings?
5. **Regression:** did replacement content break dependent scenes, IDs, timing, or saves?

Acceptance requires evidence from the target build. A clean import or attractive source render alone is insufficient.

### 7. Revise and Archive

- Consolidate feedback into one prioritized list with examples and acceptance tests.
- Revise the source of truth, then regenerate derived assets; do not maintain divergent “final” copies.
- Record the accepted revision in the manifest and release notes.
- Archive editable sources, licenses, rejected variants with rationale if useful, and reproduction instructions.

## Deliverables

- **Creative brief:** intent, references, constraints, accessibility needs, variants, and acceptance criteria.
- **Art/audio/narrative bible:** shared visual, sonic, and storytelling rules with examples.
- **Asset and content manifest:** stable IDs, ownership, paths, revisions, dependencies, and status.
- **Approved prototype:** one representative slice with review evidence.
- **Integration notes:** import preset, naming, bus or narrative interface, and known limitations.
- **Acceptance record:** target build, reviewer, evidence, residual issues, and approved revision.

## Asset and Audio/Narrative Brief Template

```markdown
# Content Brief — <Content ID / Title>

## Ownership
- Discipline: <art / audio / narrative / cross-disciplinary>
- Owner:
- Reviewer:
- Target milestone:
- Revision:

## Player Intent
- Audience:
- Emotion / tone:
- Story or gameplay function:
- References:
- Anti-references:
- Accessibility / localization needs:

## Scope and Variants
| Variant | Trigger / state | Required? | Format / duration | Notes |
|---------|-----------------|-----------|------------------|-------|
| <variant> | <condition> | <yes/no> | <spec> | <note> |

Non-goals:
Dependencies:

## Technical Contract
- Source path / editable file:
- Runtime path / stable ID:
- Format / dimensions / color space / sample rate:
- Import preset or audio bus:
- Naming and variant rules:
- Budget: <memory / draw / voices / text length / duration>

## Narrative and Timing
- Beat / scene:
- Character voice and knowledge:
- Choices / branches / consequences:
- Music cue or SFX intent:
- Subtitle / caption / transcript key:
- Loop, interruption, pause, and replay behavior:

## Review Plan
- Prototype test:
- In-engine context:
- Evidence required: <screenshot / capture / playtest / listening test>
- Craft acceptance:
- Technical acceptance:
- Accessibility acceptance:
- Approval / open issues:
```

## Cross-Functional Handoff

| From → To | Handoff | Acceptance condition |
|-----------|---------|----------------------|
| Creative lead → Authors | Approved bible and briefs | Constraints and review criteria are explicit |
| Art → Engineering | Exported assets plus manifest | Paths resolve, presets match, variants are complete |
| Audio → Engineering | Master assets, cue sheet, and bus intent | Loops, priorities, captions, and mix expectations are documented |
| Narrative → Engineering/localization | Structured story data and keys | Branches resolve and translator context is available |
| Engineering → Creative reviewers | Integrated review build | Representative scenes expose real context and states |
| QA → Content owners | Evidence-backed defect list | Impact and required correction are reproducible |
| Content owners → Production | Accepted revision list | Required variants and accessibility alternatives are accounted for |

## Common Failure Modes

- **Style by accumulation:** each asset is individually good but the project has no coherent family language.
- **Prototype skipping:** a full batch repeats an unvalidated technical or creative mistake.
- **Final-placeholder leakage:** temporary audio, text, or art ships because status was never tracked.
- **Hidden variant explosion:** unplanned locales, resolutions, states, and directions exceed capacity.
- **Context-free approval:** a texture or cue passes alone but fails under actual camera, lighting, or mix.
- **Narrative in code:** branching text and speaker data cannot be reviewed or localized safely.
- **Audio without alternatives:** mandatory information exists only in sound or only in subtitles.
- **Manual pipeline drift:** edited exports diverge from source files and cannot be reproduced.
- **Licensing after creation:** attribution or usage rights block release.

## Related References

- [UI Design](09-godot-ui-design.md)
- [Godot Audio](10-godot-audio.md)
- [Godot Animation](08-godot-animation.md)
- [Godot Localization](19-godot-localization.md)
- [Godot Asset Pipeline](21-godot-asset-pipeline.md)
- [Content Pipelines and Data Validation](28-content-pipelines-data-validation.md)

## Sources and Limitations

Synthesized from GodoMaster UI, audio, localization, and asset-pipeline contracts plus standard cross-disciplinary production practice. Style, loudness, licensing, and content-rating requirements are project-specific; confirm them with the relevant owners and platform. No creative or technical acceptance is implied until the target build is reviewed.

## Verification Checklist

- [ ] Art, audio, and narrative direction has shared references, anti-references, and review criteria.
- [ ] Every required asset or narrative beat has a stable content ID, owner, and acceptance state.
- [ ] A representative prototype was reviewed in the engine before batch production.
- [ ] Editable sources, export settings, licenses, and attribution are preserved.
- [ ] Required state, locale, resolution, and accessibility variants are inventoried.
- [ ] Runtime paths, import presets, audio buses, and narrative keys match the integration contract.
- [ ] Review evidence covers craft, technical behavior, context, accessibility, and localization.
- [ ] Subtitles/captions, transcripts, and visual or haptic alternatives are verified where needed.
- [ ] Accepted revisions are recorded and temporary placeholders are absent from the release candidate.
