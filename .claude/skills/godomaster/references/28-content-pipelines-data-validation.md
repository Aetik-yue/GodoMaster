---
name: godot-content-pipelines-data-validation
description: "Design reproducible Godot content pipelines with schemas, stable IDs, validation, migration, fixtures, and CI gates. Use when managing JSON, CSV, Resources, imported content, mods, localization data, or large content inventories."
---

# Content Pipelines and Data Validation

A production content pipeline turns editable source data into predictable runtime content: **model → author → validate → transform → import/load → verify → migrate**. Runtime code should consume a documented contract, not silently absorb malformed or ambiguous data.

## Scope Boundary

This reference covers content modeling, authoring rules, validation layers, determinism, migrations, and release gates. It does not duplicate engine-specific APIs:

- [Asset Pipeline](21-godot-asset-pipeline.md): Godot import mechanics, import plugins, loaders, and savers.
- [File I/O and Persistence](14-godot-file-io.md): runtime reading/writing and save data.
- [Architecture and Tooling](18-godot-architecture-tooling.md): Resources and editor tooling.
- [Localization](19-godot-localization.md): translation formats, keys, and locale behavior.
- [Testing](17-godot-testing.md): unit, integration, and CI execution.

## Inputs

- **Content domains:** items, dialogue, levels, encounters, localization, settings, or mod definitions.
- **Consumers:** runtime scripts, editor tools, importers, exporters, translators, and designers.
- **Authoring environment:** text editor, spreadsheet, Godot inspector, external DCC tool, or mod package.
- **Technical constraints:** engine version, target formats, import behavior, platform limits, and save compatibility.
- **Lifecycle expectations:** edit frequency, ownership, review flow, release cadence, and rollback needs.
- **Quality criteria:** referential integrity, numeric bounds, required fields, budget limits, and deterministic output.

Start from consumer needs. Add fields only when a named system or review process uses them.

## Lifecycle Workflow

### 1. Model the Content Contract

1. Define stable IDs separately from display names; translations and display copy may change.
2. Document each field: type, required/optional status, default, units, range, nullability, and owner.
3. Define references and cardinality: one-to-one, one-to-many, or many-to-many.
4. Distinguish source-only, import-time, and runtime-only data.
5. Specify unknown-field behavior, versioning, and backward-compatibility policy.
6. Identify derived data that must be generated rather than manually maintained.

Example boundary: an item's `id` is stable; `name_key` points to localization; `icon_path` points to an asset; `rarity` is a closed enum. A localized name embedded in each item creates avoidable divergence.

### 2. Choose the Authoring Surface

| Surface | Best for | Main risk |
|---------|----------|-----------|
| JSON | Structured data, mods, versioned fixtures | Weak comments and manual syntax errors |
| CSV | Tabular authoring and spreadsheet workflows | Type inference, delimiter and encoding drift |
| Godot Resources | Editor-native inspection and typed references | Large merge conflicts and binary serialization |
| External DCC → export | Levels, meshes, animation, complex creative tools | Export mapping and reproducibility |

Choose one authoritative source per fact. Generated runtime files should be reproducible and marked as derived; do not hand-edit them.

### 3. Establish Pipeline Conventions

- Define input roots, output roots, temporary directories, and a clear exclusion boundary for non-runtime tools.
- Pin tool versions and record engine version for import-sensitive content.
- Use stable IDs in references instead of fragile array positions where possible.
- Specify encoding, line endings, decimal separator, date format, path case, and locale-independent formatting.
- Normalize paths and reject absolute machine-specific paths.
- Make generation deterministic: stable ordering, explicit seeds where randomness exists, and no timestamps unless required.
- Keep source assets and `.import` metadata under the project's version-control policy; exclude regenerable caches such as `.godot/`.

### 4. Validate in Layers

1. **Syntax:** parseable JSON/CSV/Resource data with the expected encoding.
2. **Schema:** required fields, types, nullability, unknown fields, and closed enums.
3. **Semantics:** ranges, units, unique IDs, reference targets, and dependency ordering.
4. **Cross-content:** unlock prerequisites, encounter budgets, narrative branch targets, localization coverage.
5. **Asset existence:** referenced paths resolve after import and are not accidentally excluded.
6. **Runtime integration:** representative content loads, displays, plays, saves, and reloads correctly.
7. **Release regression:** full inventories pass aggregate budgets and critical fixtures.

Report actionable errors: content ID, source path, field, rule, observed value, and suggested correction. Fail the pipeline on errors; treat warnings as owned decisions rather than permanent noise.

### 5. Build Fixtures and Golden Samples

- Create minimal valid examples for every content type.
- Add invalid fixtures for each validation rule so error reporting is tested.
- Include edge cases: empty collections, maximum counts, missing optional values, duplicate IDs, and broken references.
- Keep golden outputs for deterministic transforms; review intentional changes rather than regenerating blindly.
- Exercise content through the same loading path used by the game or production tooling.

### 6. Integrate and Verify

Run validation before expensive import or packaging steps, then verify imported results and runtime behavior. A schema pass does not prove that a texture imported, a font contains glyphs, a dialogue branch is reachable, or an encounter fits its budget.

CI should produce a machine-readable summary and a short human-readable failure list. Never let a pipeline report success while silently skipping files.

### 7. Version and Migrate

- Increment a schema or content-pack version when compatibility changes.
- Provide explicit migrations for saves, mods, or derived content that must survive upgrades.
- Keep migration tests for old fixtures and define behavior for unsupported future versions.
- Prefer additive changes; deprecate before removing when consumers need transition time.
- Record the migration owner, rollback path, and whether old and new content can coexist.

## Deliverables

- **Content contract:** entities, fields, IDs, references, defaults, units, and version policy.
- **Schema/lint plan:** validation layers, severity, commands, outputs, and CI gates.
- **Pipeline map:** sources, transforms, generated outputs, import/load boundaries, and owners.
- **Fixture suite:** valid, invalid, edge-case, and migration samples with expected results.
- **Validation report:** errors, warnings, skipped files, budget summaries, and build identity.
- **Migration guide:** supported versions, conversion steps, tests, and rollback behavior.

## Content Schema and Lint Plan Template

```markdown
# Content Schema / Lint Plan — <Domain / Pack>

## Contract
- Owner:
- Version:
- Authoring source:
- Generated outputs:
- Consumers:
- Engine / tool versions:

## Entities
| Entity | Stable ID field | Required fields | References | Derived fields |
|--------|-----------------|-----------------|------------|----------------|
| <entity> | <field> | <fields> | <targets> | <fields> |

## Field Rules
| Field | Type | Required | Default | Units / range / enum | Null policy |
|-------|------|----------|---------|----------------------|------------|
| <field> | <type> | <yes/no> | <value> | <rule> | <policy> |

## Validation Layers
| Layer | Rule | Severity | Scope | Owner |
|-------|------|----------|-------|-------|
| Syntax | <parse/encoding> | <error/warning> | <files> | <name> |
| Schema | <types/required/unknown> | <level> | <records> | <name> |
| Semantic | <bounds/enums/unique IDs> | <level> | <records> | <name> |
| Referential | <targets/dependencies> | <level> | <pack> | <name> |
| Content | <budgets/branches/locales> | <level> | <pack> | <name> |
| Runtime | <load/display/save/reload> | <level> | <fixtures> | <name> |

## Pipeline Gates
1. <source validation command> — <pass condition>
2. <deterministic transform> — <expected output check>
3. <import / resource check> — <missing or stale asset policy>
4. <fixture and migration tests> — <required suites>
5. <release aggregate validation> — <budget and coverage threshold>

## Reporting
- Error format: <path, ID, field, rule, observed value, fix>
- Machine-readable report:
- Human summary:
- Skipped-file policy: <fail / approved allowlist>
- Warning owner and expiry:

## Migration
- From version:
- To version:
- Save/mod compatibility:
- Test fixtures:
- Rollback:
```

## Cross-Functional Handoff

| From → To | Handoff | Acceptance condition |
|-----------|---------|----------------------|
| Design/content → Engineering | Contract and representative samples | Field meaning, edge cases, and ownership are explicit |
| Engineering → Authors | Schema, templates, and lint messages | Authors can correct errors without reading runtime code |
| Engineering → Art/audio | Path, naming, and import contract | Referenced assets resolve with reviewed presets |
| Localization → Pipeline | Keys, locale coverage, and plural context | Missing or unused keys have an agreed policy |
| QA → Pipeline owner | Reproducible invalid fixtures and failures | Each rule has a test and actionable diagnostic |
| Pipeline owner → Release | Validation and migration report | No unowned errors, silent skips, or unsupported versions |
| Release → Support | Known content issues and compatibility notes | Player-facing workarounds match actual limitations |

## Common Failure Modes

- **Display names as IDs:** renaming or translation breaks references and saves.
- **Spreadsheet as schema:** inferred types, duplicate headers, and locale-dependent formatting corrupt content.
- **Validation only at runtime:** players discover errors that a build-time check could catch.
- **Reference by array index:** reordering content silently changes behavior.
- **Hand-edited generated files:** the next pipeline run overwrites fixes and drifts from source.
- **Silent defaulting:** missing required data becomes plausible but incorrect runtime content.
- **Nondeterministic generation:** unstable ordering, random sampling, or machine paths make reviews unreproducible.
- **Warnings forever:** growing warning volume hides real failures.
- **Migration without fixtures:** old saves or mods fail only after release.
- **Ignored skipped files:** exclusions make a green build falsely look complete.

## Related References

- [Workflow and Versioning](00-workflow-and-versioning.md)
- [Godot Asset Pipeline](21-godot-asset-pipeline.md)
- [File I/O and Persistence](14-godot-file-io.md)
- [Architecture and Tooling](18-godot-architecture-tooling.md)
- [Godot Localization](19-godot-localization.md)
- [Godot Testing](17-godot-testing.md)

## Sources and Limitations

Synthesized from GodoMaster asset, persistence, localization, architecture, and testing references plus standard schema-validation and data-pipeline practice. JSON Schema, spreadsheet linting, and CI providers are implementation choices rather than requirements; adapt the plan to the project's tools. No pipeline is considered verified until its commands run against the actual repository and candidate build.

## Verification Checklist

- [ ] Every content entity has documented stable IDs, field rules, owners, and a version policy.
- [ ] One authoritative source exists for each fact; generated outputs are reproducible and clearly derived.
- [ ] Syntax, schema, semantic, referential, asset, and runtime checks have explicit pass/fail gates.
- [ ] Valid, invalid, edge-case, and migration fixtures exist with expected results.
- [ ] Errors identify the source path, content ID, field, rule, observed value, and correction.
- [ ] Pipeline output is deterministic under the pinned engine and tool versions.
- [ ] Referenced assets resolve after import, and skipped or excluded files cannot produce false success.
- [ ] Localization keys, plural context, and locale coverage follow an agreed validation policy.
- [ ] Old saves, content packs, or mod fixtures pass migration tests before release.
- [ ] Runtime integration tests prove representative content loads, displays, saves, and reloads correctly.
