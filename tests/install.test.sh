#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEST_ROOT="$(mktemp -d)"
trap 'rm -rf "$TEST_ROOT"' EXIT

FIXTURE="${TEST_ROOT}/repo"
HOME_DIR="${TEST_ROOT}/home"
STANDALONE="${TEST_ROOT}/standalone"
SKILL_DIR="${FIXTURE}/.claude/skills/godomaster"
TARGET="${HOME_DIR}/.claude/skills/godomaster"
RECEIPT="${TARGET}/.godomaster-receipt.json"
PASS_COUNT=0

unset GODOMASTER_REF GODOMASTER_REPOSITORY

fail() {
    printf 'FAIL: %s\n' "$*" >&2
    exit 1
}

pass() {
    PASS_COUNT=$((PASS_COUNT + 1))
    printf 'PASS: %s\n' "$*"
}

expect_status() {
    local expected="$1" description="$2" status
    shift 2
    if "$@" >"${TEST_ROOT}/command.log" 2>&1; then
        status=0
    else
        status=$?
    fi
    if [[ "$status" -ne "$expected" ]]; then
        cat "${TEST_ROOT}/command.log" >&2
        fail "${description}: expected status ${expected}, got ${status}"
    fi
    pass "$description"
}

run_install() {
    HOME="$HOME_DIR" bash "${FIXTURE}/install.sh" "$@"
}

run_standalone() {
    HOME="$HOME_DIR" GODOMASTER_REPOSITORY="$FIXTURE" bash "${STANDALONE}/install.sh" "$@"
}

mkdir -p "$SKILL_DIR/references" "$HOME_DIR" "$STANDALONE"
cp "${ROOT}/install.sh" "${FIXTURE}/install.sh"
cp "${ROOT}/install.sh" "${STANDALONE}/install.sh"

cat > "${FIXTURE}/skill.json" <<'EOF'
{
  "name": "godomaster",
  "version": "1.0.0",
  "repository": "https://example.invalid/godomaster"
}
EOF
cat > "${SKILL_DIR}/SKILL.md" <<'EOF'
# GodoMaster

Read [workflow](references/00-workflow.md) first.

| Task | Primary reference |
|------|-------------------|
| Routing | `references/01-routing.md` |
EOF
printf '# Workflow\n' > "${SKILL_DIR}/references/00-workflow.md"
printf '# Routing\n' > "${SKILL_DIR}/references/01-routing.md"
cat > "${SKILL_DIR}/lifecycle.json" <<'EOF'
{"schemaVersion":1,"stages":[{"id":"foundation","order":0,"name":{"en":"Foundation","zh":"基础"},"description":{"en":"Fixture","zh":"测试"},"entryEvidence":"Fixture","exitEvidence":"Fixture","referenceIds":["00-workflow","01-routing"]}]}
EOF
printf '# GodoMaster\n' > "${FIXTURE}/README.md"
printf '# GodoMaster (English)\n' > "${FIXTURE}/README.en.md"
cp "${ROOT}/icon.png" "${FIXTURE}/icon.png"
cp "${ROOT}/icon.svg" "${FIXTURE}/icon.svg"

git -C "$FIXTURE" init -q
git -C "$FIXTURE" config user.name 'Installer Tests'
git -C "$FIXTURE" config user.email 'installer-tests@example.invalid'
git -C "$FIXTURE" config commit.gpgsign false
git -C "$FIXTURE" add .
git -C "$FIXTURE" commit -qm 'fixture v1'
TAG_COMMIT="$(git -C "$FIXTURE" rev-parse HEAD)"
git -C "$FIXTURE" tag v-test

cat > "${FIXTURE}/skill.json" <<'EOF'
{
  "name": "godomaster",
  "version": "1.1.0",
  "repository": "https://example.invalid/godomaster"
}
EOF
printf '# Routing updated\n' > "${SKILL_DIR}/references/01-routing.md"
git -C "$FIXTURE" add .
git -C "$FIXTURE" commit -qm 'fixture v1.1'
HEAD_COMMIT="$(git -C "$FIXTURE" rev-parse HEAD)"

expect_status 0 'help succeeds' run_install --help
expect_status 2 'unknown arguments fail with usage status' run_install --unknown
expect_status 2 'check without a receipt returns 2' run_install --check
expect_status 2 'remote install requires an explicit ref' run_standalone

run_install
[[ -f "${TARGET}/SKILL.md" ]] || fail 'first install did not copy SKILL.md'
[[ -f "${TARGET}/lifecycle.json" ]] || fail 'first install did not copy lifecycle.json'
[[ -f "${TARGET}/references/00-workflow.md" ]] || fail 'first install did not copy workflow reference'
[[ -f "${TARGET}/references/01-routing.md" ]] || fail 'first install did not copy routing reference'
[[ -f "${TARGET}/icon.png" ]] || fail 'first install did not copy icon.png'
[[ -f "${TARGET}/icon.svg" ]] || fail 'first install did not copy icon.svg'
[[ -f "${RECEIPT}" ]] || fail 'first install did not write a receipt'
grep -Fq '"schemaVersion": 1' "$RECEIPT" || fail 'receipt schemaVersion is missing'
grep -Fq '"name": "godomaster"' "$RECEIPT" || fail 'receipt name is missing'
grep -Fq '"version": "1.1.0"' "$RECEIPT" || fail 'receipt version is incorrect'
grep -Fq "\"ref\": \"${HEAD_COMMIT}\"" "$RECEIPT" || fail 'local default ref is not HEAD'
grep -Fq "\"commit\": \"${HEAD_COMMIT}\"" "$RECEIPT" || fail 'receipt commit is incorrect'
grep -Fq '"repository": "https://github.com/Aetik-yue/GodoMaster.git"' "$RECEIPT" || fail 'receipt repository is missing'
grep -Fq '"path": "SKILL.md", "sha256": "' "$RECEIPT" || fail 'receipt has no SKILL.md hash'
grep -Fq '"path": "references/01-routing.md", "sha256": "' "$RECEIPT" || fail 'receipt has no reference hash'
grep -Fq '"path": "icon.png", "sha256": "' "$RECEIPT" || fail 'receipt has no PNG hash'
grep -Fq '"path": "icon.svg", "sha256": "' "$RECEIPT" || fail 'receipt has no SVG hash'
pass 'first install copies required files and writes a complete receipt'

expect_status 0 'check passes after installation' run_install --check
node -e 'const fs = require("fs"); const path = process.argv[1]; const receipt = JSON.parse(fs.readFileSync(path, "utf8")); fs.writeFileSync(path, JSON.stringify(receipt, null, 2));' "$RECEIPT"
expect_status 0 'check accepts reformatted valid JSON receipts' run_install --check
cp "$RECEIPT" "${TEST_ROOT}/receipt.valid"
node -e 'const fs = require("fs"); const path = process.argv[1]; const receipt = JSON.parse(fs.readFileSync(path, "utf8")); receipt.files.push({path: "bad.md", sha256: "invalid"}); fs.writeFileSync(path, JSON.stringify(receipt));' "$RECEIPT"
expect_status 1 'check rejects a partially invalid managed file list' run_install --check
mv "${TEST_ROOT}/receipt.valid" "$RECEIPT"
printf '{}\n' > "${TARGET}/references/.godomaster-receipt.json"
expect_status 1 'check rejects nested unmanaged receipt files' run_install --check
rm "${TARGET}/references/.godomaster-receipt.json"
cp "$RECEIPT" "${TEST_ROOT}/receipt.before"
run_install
cmp -s "$RECEIPT" "${TEST_ROOT}/receipt.before" || fail 'repeat install rewrote the receipt'
pass 'repeat install is idempotent'

printf '\nTampered\n' >> "${TARGET}/SKILL.md"
expect_status 1 'check detects a tampered managed file' run_install --check
run_install
expect_status 0 'normal reinstall repairs tampering' run_install --check

printf '\nTampered reference\n' >> "${TARGET}/references/01-routing.md"
expect_status 1 'check detects a tampered reference hash' run_install --check
run_install --force
expect_status 0 'force reinstall repairs reference tampering' run_install --check

run_install --ref v-test
grep -Fq '"version": "1.0.0"' "$RECEIPT" || fail 'tag install used the wrong version'
grep -Fq '"ref": "v-test"' "$RECEIPT" || fail 'tag install did not record the tag'
grep -Fq "\"commit\": \"${TAG_COMMIT}\"" "$RECEIPT" || fail 'tag install did not resolve the tag commit'
expect_status 0 'check accepts an explicit tag ref' run_install --check --ref v-test
expect_status 1 'check detects a ref mismatch against current HEAD' run_install --check
run_install
expect_status 0 'default install returns to current HEAD' run_install --check

expect_status 0 'remote-style clone resolves and installs a tag' run_standalone --ref v-test
grep -Fq '"version": "1.0.0"' "$RECEIPT" || fail 'remote-style install used the wrong version'
grep -Fq '"ref": "v-test"' "$RECEIPT" || fail 'remote-style install did not record the tag'
grep -Fq "\"commit\": \"${TAG_COMMIT}\"" "$RECEIPT" || fail 'remote-style install did not resolve the tag'
expect_status 0 'check validates a remote-style tagged install' run_standalone --check --ref v-test
# The child bash intentionally expands these positional parameters.
# shellcheck disable=SC2016
expect_status 0 'stdin invocation uses the configured repository' bash -c 'cd "$1" && HOME="$2" GODOMASTER_REPOSITORY="$3" bash -s -- --ref v-test < "$4"' _ "$ROOT" "$HOME_DIR" "$FIXTURE" "${STANDALONE}/install.sh"
grep -Fq '"version": "1.0.0"' "$RECEIPT" || fail 'stdin invocation reused the current repository instead of the configured source'
pass 'stdin invocation does not mistake the current directory for the script directory'
run_install

printf '\nDirty source\n' >> "${SKILL_DIR}/SKILL.md"
expect_status 1 'dirty local source is refused before replacement' run_install --force
git -C "$FIXTURE" checkout -- .claude/skills/godomaster/SKILL.md
expect_status 0 'old installation remains valid after dirty source refusal' run_install --check

cp "$RECEIPT" "${TEST_ROOT}/receipt.before-missing-route"
rm "${SKILL_DIR}/references/01-routing.md"
expect_status 1 'missing source route fails before replacement' run_install --force
cmp -s "$RECEIPT" "${TEST_ROOT}/receipt.before-missing-route" || fail 'failed validation changed the old receipt'
git -C "$FIXTURE" checkout -- .claude/skills/godomaster/references/01-routing.md
expect_status 0 'old installation remains valid after source validation failure' run_install --check

REAL_MV="$(command -v mv)"
SHIM_DIR="${TEST_ROOT}/bin"
mkdir -p "$SHIM_DIR"
cat > "${SHIM_DIR}/mv" <<EOF
#!/usr/bin/env bash
for arg in "\$@"; do
    if [[ "\$arg" == *".godomaster.staging."* ]]; then
        for candidate in "\$@"; do
            if [[ "\$candidate" == *"/.claude/skills/godomaster" ]]; then
                exit 1
            fi
        done
    fi
done
exec "${REAL_MV}" "\$@"
EOF
chmod +x "${SHIM_DIR}/mv"
cp "$RECEIPT" "${TEST_ROOT}/receipt.before-rollback"
expect_status 1 'activation failure returns nonzero' env PATH="${SHIM_DIR}:${PATH}" HOME="$HOME_DIR" bash "${FIXTURE}/install.sh" --force
cmp -s "$RECEIPT" "${TEST_ROOT}/receipt.before-rollback" || fail 'rollback did not restore the old receipt'
expect_status 0 'rollback restores a valid old installation' run_install --check
if find "${HOME_DIR}/.claude/skills" -maxdepth 1 -name '.godomaster.*' | grep -q .; then
    fail 'transaction staging or backup directories were not cleaned up'
fi
pass 'transaction cleanup removes staging and backup directories'

printf '\nAll %s installer tests passed.\n' "$PASS_COUNT"
