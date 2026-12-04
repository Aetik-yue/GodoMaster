#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${GODOMASTER_REPOSITORY:-https://github.com/Aetik-yue/GodoMaster.git}"
TARGET="${HOME}/.claude/skills/godomaster"
RECEIPT_NAME=".godomaster-receipt.json"
TMP_ROOT=""
STAGING=""
BACKUP=""
OLD_MOVED=0
INSTALLED=0
ISSUE=""
SOURCE_ROUTES=()

usage() {
    cat <<'EOF'
Usage: install.sh [--ref <tag-or-commit>] [--check] [--force|-f] [--help]

Install GodoMaster into $HOME/.claude/skills/godomaster.

Options:
  --ref <tag-or-commit>  Install a specific tag or commit.
  --check               Validate the installation without changing it.
  --force, -f           Reinstall even when the current version is complete.
  --help                Show this help.

GODOMASTER_REF can provide the ref when --ref is omitted. A remote install
requires an explicit ref. GODOMASTER_REPOSITORY can override the repository URL.
EOF
}

fail() {
    printf 'Error: %s\n' "$*" >&2
    exit 1
}

usage_error() {
    printf 'Error: %s\n' "$*" >&2
    usage >&2
    exit 2
}

cleanup() {
    local status=$? keep_backup=0
    trap - EXIT INT TERM
    if [[ "$INSTALLED" -eq 0 && "$OLD_MOVED" -eq 1 && ! -e "$TARGET" && ! -L "$TARGET" ]]; then
        if ! mv "$BACKUP" "$TARGET"; then
            printf 'Error: failed to restore the previous installation; backup kept at %s\n' "$BACKUP" >&2
            keep_backup=1
            status=1
        fi
    fi
    [[ -z "$STAGING" ]] || rm -rf "$STAGING" || true
    [[ "$keep_backup" -eq 1 ]] || rm -rf "$BACKUP" || true
    [[ -z "$TMP_ROOT" ]] || rm -rf "$TMP_ROOT" || true
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

REF="${GODOMASTER_REF:-}"
CHECK=0
FORCE=0
HELP=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        --ref)
            [[ $# -ge 2 && -n "$2" && "$2" != -* ]] || usage_error "--ref requires a tag or commit"
            REF="$2"
            shift 2
            ;;
        --check)
            CHECK=1
            shift
            ;;
        --force|-f)
            FORCE=1
            shift
            ;;
        --help)
            HELP=1
            shift
            ;;
        *)
            usage_error "unknown argument: $1"
            ;;
    esac
done

if [[ "$HELP" -eq 1 ]]; then
    usage
    exit 0
fi

command -v git >/dev/null 2>&1 || fail "git is required"

hash_file() {
    local output
    if command -v sha256sum >/dev/null 2>&1; then
        output="$(sha256sum "$1")" || return 1
        printf '%s' "${output%% *}"
    elif command -v shasum >/dev/null 2>&1; then
        output="$(shasum -a 256 "$1")" || return 1
        printf '%s' "${output%% *}"
    elif command -v openssl >/dev/null 2>&1; then
        output="$(openssl dgst -sha256 "$1")" || return 1
        printf '%s' "${output##* }"
    elif command -v python3 >/dev/null 2>&1; then
        python3 -I -c 'import hashlib, sys; sys.stdout.write(hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest())' "$1"
    elif command -v python >/dev/null 2>&1; then
        python -I -c 'import hashlib, sys; sys.stdout.write(hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest())' "$1"
    else
        fail "a SHA-256 tool is required (sha256sum, shasum, openssl, or Python)"
    fi
}

json_field() {
    local file="$1" key="$2" value=""
    if command -v node >/dev/null 2>&1; then
        value="$(node -e 'const fs = require("fs"); const value = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))[process.argv[2]]; if (typeof value !== "string" && typeof value !== "number") process.exit(1); process.stdout.write(String(value));' "$file" "$key")" || return 1
    elif command -v python3 >/dev/null 2>&1; then
        value="$(python3 -I -c 'import json, sys; value = json.load(open(sys.argv[1], encoding="utf-8"))[sys.argv[2]]; sys.exit(1) if not isinstance(value, (str, int, float)) else sys.stdout.write(str(value))' "$file" "$key")" || return 1
    elif command -v python >/dev/null 2>&1; then
        value="$(python -I -c 'import json, sys; value = json.load(open(sys.argv[1], encoding="utf-8"))[sys.argv[2]]; sys.exit(1) if not isinstance(value, (str, int, float)) else sys.stdout.write(str(value))' "$file" "$key")" || return 1
    else
        value="$(sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p" "$file")"
        if [[ -z "$value" ]]; then
            value="$(sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*\\([0-9][0-9]*\\).*/\\1/p" "$file")"
        fi
        value="${value%%$'\n'*}"
        [[ -n "$value" ]] || return 1
    fi
    [[ -n "$value" ]] || return 1
    printf '%s' "$value"
}

validate_json() {
    local file="$1"
    if command -v node >/dev/null 2>&1; then
        node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$file"
    elif command -v python3 >/dev/null 2>&1; then
        python3 -I -c 'import json, sys; json.load(open(sys.argv[1], encoding="utf-8"))' "$file"
    elif command -v python >/dev/null 2>&1; then
        python -I -c 'import json, sys; json.load(open(sys.argv[1], encoding="utf-8"))' "$file"
    else
        grep -q '^{' "$file" && grep -q '^}$' "$file"
    fi
}

RECEIPT_ENTRY_RE='^[[:space:]]*\{"path":[[:space:]]*"([^"]*)",[[:space:]]*"sha256":[[:space:]]*"([0-9a-fA-F]{64})"\},?[[:space:]]*$'

receipt_entries() {
    local receipt="$1" line
    if command -v node >/dev/null 2>&1; then
        node -e 'const fs = require("fs"); const receipt = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); if (!Array.isArray(receipt.files)) process.exit(1); for (const file of receipt.files) { if (!file || typeof file.path !== "string" || typeof file.sha256 !== "string" || !/^[0-9a-fA-F]{64}$/.test(file.sha256)) process.exit(1); process.stdout.write(file.path + "\t" + file.sha256.toLowerCase() + "\n"); }' "$receipt"
    elif command -v python3 >/dev/null 2>&1; then
        python3 -I -c '
import json, re, sys
receipt = json.load(open(sys.argv[1], encoding="utf-8"))
files = receipt.get("files")
if not isinstance(files, list):
    sys.exit(1)
for file in files:
    if not isinstance(file, dict) or not isinstance(file.get("path"), str) or not isinstance(file.get("sha256"), str) or not re.fullmatch(r"[0-9a-fA-F]{64}", file["sha256"]):
        sys.exit(1)
    sys.stdout.write(file["path"] + "\t" + file["sha256"].lower() + "\n")
' "$receipt"
    elif command -v python >/dev/null 2>&1; then
        python -I -c '
import json, re, sys
receipt = json.load(open(sys.argv[1], encoding="utf-8"))
files = receipt.get("files")
if not isinstance(files, list):
    sys.exit(1)
for file in files:
    if not isinstance(file, dict) or not isinstance(file.get("path"), str) or not isinstance(file.get("sha256"), str) or not re.fullmatch(r"[0-9a-fA-F]{64}", file["sha256"]):
        sys.exit(1)
    sys.stdout.write(file["path"] + "\t" + file["sha256"].lower() + "\n")
' "$receipt"
    else
        while IFS= read -r line; do
            if [[ "$line" =~ $RECEIPT_ENTRY_RE ]]; then
                printf '%s\t%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
            fi
        done < "$receipt"
    fi
}

json_escape() {
    local value="$1"
    value="${value//\\/\\\\}"
    value="${value//\"/\\\"}"
    value="${value//$'\n'/\\n}"
    value="${value//$'\r'/\\r}"
    value="${value//$'\t'/\\t}"
    value="${value//$'\b'/\\b}"
    value="${value//$'\f'/\\f}"
    printf '%s' "$value"
}

required_files_error() {
    local root="$1" skill="${1}/SKILL.md" route
    [[ -f "$skill" ]] || { printf 'SKILL.md is missing'; return 1; }
    [[ -f "${root}/lifecycle.json" ]] || { printf 'lifecycle.json is missing'; return 1; }
    while IFS= read -r route; do
        [[ -n "$route" ]] || continue
        case "$route" in
            ../*|*/../*|*/..) printf 'unsafe reference path: %s' "$route"; return 1 ;;
        esac
        [[ -f "${root}/${route}" ]] || { printf 'required reference is missing: %s' "$route"; return 1; }
    done < <(grep -oE 'references/[A-Za-z0-9._/-]+\.md' "$skill" | sort -u || true)
    return 0
}

resolve_source() {
    local script_path="${BASH_SOURCE[0]:-}" script_dir="" local_skill export_dir resolved dirty
    if [[ -n "$script_path" && -f "$script_path" ]]; then
        script_dir="$(cd "$(dirname "$script_path")" && pwd)"
    fi
    local_skill="${script_dir}/.claude/skills/godomaster"

    if [[ -n "$script_dir" && -d "$local_skill" ]]; then
        git -C "$script_dir" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "local source is not a git repository"
        SOURCE_REPOSITORY="$(git -C "$script_dir" config --get remote.origin.url 2>/dev/null || true)"
        [[ -n "$SOURCE_REPOSITORY" ]] || SOURCE_REPOSITORY="$REPO_URL"
        if [[ -n "$REF" ]]; then
            if ! resolved="$(git -C "$script_dir" rev-parse --verify "${REF}^{commit}" 2>/dev/null)"; then
                usage_error "cannot resolve ref: $REF"
            fi
            TMP_ROOT="$(mktemp -d)"
            export_dir="${TMP_ROOT}/source"
            mkdir -p "$export_dir"
            if ! git -C "$script_dir" archive --format=tar "$resolved" | tar -xf - -C "$export_dir"; then
                fail "failed to export ref: $REF"
            fi
            SOURCE_ROOT="$export_dir"
            SOURCE_REF="$REF"
            SOURCE_COMMIT="$resolved"
        else
            dirty="$(git -C "$script_dir" status --porcelain -- .claude/skills/godomaster skill.json README.md README.en.md)"
            [[ -z "$dirty" ]] || fail "local source has uncommitted changes; commit or stash them, or select a committed --ref"
            if ! SOURCE_COMMIT="$(git -C "$script_dir" rev-parse --verify HEAD 2>/dev/null)"; then
                fail "local source has no HEAD commit"
            fi
            SOURCE_ROOT="$script_dir"
            SOURCE_REF="$SOURCE_COMMIT"
        fi
    else
        [[ -n "$REF" ]] || usage_error "a remote install requires --ref or GODOMASTER_REF"
        TMP_ROOT="$(mktemp -d)"
        if ! git clone --quiet --no-checkout "$REPO_URL" "${TMP_ROOT}/repo"; then
            fail "clone failed: $REPO_URL"
        fi
        if ! SOURCE_COMMIT="$(git -C "${TMP_ROOT}/repo" rev-parse --verify "${REF}^{commit}" 2>/dev/null)"; then
            usage_error "cannot resolve ref: $REF"
        fi
        if ! git -C "${TMP_ROOT}/repo" checkout --quiet --detach "$SOURCE_COMMIT"; then
            fail "failed to detach at ref: $REF"
        fi
        SOURCE_ROOT="${TMP_ROOT}/repo"
        SOURCE_REF="$REF"
        SOURCE_REPOSITORY="$REPO_URL"
    fi

    SOURCE_SKILL="${SOURCE_ROOT}/.claude/skills/godomaster"
    [[ -f "${SOURCE_SKILL}/SKILL.md" ]] || fail "SKILL.md is missing from the selected source"
    [[ -f "${SOURCE_ROOT}/skill.json" ]] || fail "skill.json is missing from the selected source"
    if ! SOURCE_NAME="$(json_field "${SOURCE_ROOT}/skill.json" name)"; then
        fail "skill.json has no readable name"
    fi
    if ! SOURCE_VERSION="$(json_field "${SOURCE_ROOT}/skill.json" version)"; then
        fail "skill.json has no readable version"
    fi

    SOURCE_ROUTES=()
    local route
    while IFS= read -r route; do
        [[ -n "$route" ]] || continue
        SOURCE_ROUTES+=("$route")
    done < <(grep -oE 'references/[A-Za-z0-9._/-]+\.md' "${SOURCE_SKILL}/SKILL.md" | sort -u || true)
    [[ ${#SOURCE_ROUTES[@]} -gt 0 ]] || fail "SKILL.md contains no routed references"
    if ! required_files_error "$SOURCE_SKILL"; then
        fail "$(required_files_error "$SOURCE_SKILL")"
    fi
}

installation_issue() {
    local root="$1" expected_version="$2" expected_commit="$3" expected_ref="$4" compare_ref="$5"
    local receipt="${root}/${RECEIPT_NAME}"
    local schema name version ref commit installed_at repository path hash actual expected entries
    local -a paths=() hashes=()
    local found=0
    ISSUE=""

    [[ -f "$receipt" ]] || { ISSUE="receipt is missing"; return 1; }
    validate_json "$receipt" || { ISSUE="receipt is not valid JSON"; return 1; }
    schema="$(json_field "$receipt" schemaVersion)" || { ISSUE="receipt schemaVersion is missing"; return 1; }
    name="$(json_field "$receipt" name)" || { ISSUE="receipt name is missing"; return 1; }
    version="$(json_field "$receipt" version)" || { ISSUE="receipt version is missing"; return 1; }
    ref="$(json_field "$receipt" ref)" || { ISSUE="receipt ref is missing"; return 1; }
    commit="$(json_field "$receipt" commit)" || { ISSUE="receipt commit is missing"; return 1; }
    installed_at="$(json_field "$receipt" installedAt)" || { ISSUE="receipt installedAt is missing"; return 1; }
    repository="$(json_field "$receipt" repository)" || { ISSUE="receipt repository is missing"; return 1; }
    [[ "$schema" == "1" ]] || { ISSUE="unsupported receipt schemaVersion"; return 1; }
    [[ "$name" == "${SOURCE_NAME:-godomaster}" ]] || { ISSUE="receipt name does not match the source"; return 1; }
    [[ -n "$installed_at" && -n "$repository" ]] || { ISSUE="receipt metadata is incomplete"; return 1; }
    [[ "$version" == "$expected_version" ]] || { ISSUE="installed version differs from the source"; return 1; }
    [[ "$commit" == "$expected_commit" ]] || { ISSUE="installed commit differs from the source"; return 1; }
    if [[ "$compare_ref" == "1" && "$ref" != "$expected_ref" ]]; then
        ISSUE="installed ref differs from the source"
        return 1
    fi

    if ! required_files_error "$root"; then
        ISSUE="$(required_files_error "$root")"
        return 1
    fi
    for expected in "${SOURCE_ROUTES[@]}"; do
        [[ -f "${root}/${expected}" ]] || { ISSUE="source reference is not installed: $expected"; return 1; }
    done

    if ! entries="$(receipt_entries "$receipt")"; then
        ISSUE="receipt contains an invalid managed file entry"
        return 1
    fi
    while IFS=$'\t' read -r path hash; do
        [[ -n "$path" ]] || continue
        hash="$(printf '%s' "$hash" | tr '[:upper:]' '[:lower:]')"
        case "$path" in
            ""|/*|..|../*|*/../*|*/..|*\\*) ISSUE="unsafe managed path in receipt: $path"; return 1 ;;
        esac
        if [[ ${#paths[@]} -gt 0 ]]; then
            for expected in "${paths[@]}"; do
                [[ "$expected" != "$path" ]] || { ISSUE="duplicate managed path in receipt: $path"; return 1; }
            done
        fi
        paths+=("$path")
        hashes+=("$hash")
    done <<< "$entries"
    [[ ${#paths[@]} -gt 0 ]] || { ISSUE="receipt has no managed files"; return 1; }

    local i
    for i in "${!paths[@]}"; do
        path="${paths[$i]}"
        [[ -f "${root}/${path}" ]] || { ISSUE="managed file is missing: $path"; return 1; }
        hash="$(hash_file "${root}/${path}")" || { ISSUE="cannot hash managed file: $path"; return 1; }
        [[ "$hash" == "${hashes[$i]}" ]] || { ISSUE="managed file hash differs: $path"; return 1; }
    done

    while IFS= read -r -d '' actual; do
        path="${actual#"${root}/"}"
        [[ "$path" != "$RECEIPT_NAME" ]] || continue
        for expected in "${paths[@]}"; do
            [[ "$expected" != "$path" ]] || { found=1; break; }
        done
        [[ "${found:-0}" -eq 1 ]] || { ISSUE="unmanaged file found: $path"; return 1; }
        found=0
    done < <(find "$root" -type f -print0)
    return 0
}

write_receipt() {
    local root="$1" list="$2" rel hash first=1
    {
        printf '{\n'
        printf '  "schemaVersion": 1,\n'
        printf '  "name": "%s",\n' "$(json_escape "$SOURCE_NAME")"
        printf '  "version": "%s",\n' "$(json_escape "$SOURCE_VERSION")"
        printf '  "ref": "%s",\n' "$(json_escape "$SOURCE_REF")"
        printf '  "commit": "%s",\n' "$(json_escape "$SOURCE_COMMIT")"
        printf '  "installedAt": "%s",\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
        printf '  "repository": "%s",\n' "$(json_escape "$SOURCE_REPOSITORY")"
        printf '  "files": [\n'
        while IFS= read -r -d '' rel; do
            rel="${rel#./}"
            hash="$(hash_file "${root}/${rel}")" || fail "cannot hash ${rel}"
            [[ "$first" -eq 1 ]] || printf ',\n'
            printf '    {"path": "%s", "sha256": "%s"}' "$(json_escape "$rel")" "$hash"
            first=0
        done < "$list"
        printf '\n  ]\n'
        printf '}\n'
    } > "${root}/${RECEIPT_NAME}"
}

if [[ "$CHECK" -eq 1 && ! -f "${TARGET}/${RECEIPT_NAME}" ]]; then
    printf 'No installation receipt found at %s\n' "${TARGET}/${RECEIPT_NAME}" >&2
    exit 2
fi

resolve_source

if [[ "$CHECK" -eq 1 ]]; then
    if installation_issue "$TARGET" "$SOURCE_VERSION" "$SOURCE_COMMIT" "$SOURCE_REF" 1; then
        printf 'Installation is valid: GodoMaster %s (%s) at %s\n' "$SOURCE_VERSION" "$SOURCE_COMMIT" "$TARGET"
        exit 0
    fi
    printf 'Installation drift: %s\n' "$ISSUE" >&2
    exit 1
fi

if [[ "$FORCE" -eq 0 && -e "$TARGET" ]] && installation_issue "$TARGET" "$SOURCE_VERSION" "$SOURCE_COMMIT" "$SOURCE_REF" 0; then
    printf 'Already installed at %s\n' "$TARGET"
    exit 0
fi

SKILLS_DIR="$(dirname "$TARGET")"
mkdir -p "$SKILLS_DIR"
STAGING="$(mktemp -d "${SKILLS_DIR}/.godomaster.staging.XXXXXX")"
BACKUP="$(mktemp -d "${SKILLS_DIR}/.godomaster.backup.XXXXXX")"
rmdir "$BACKUP"

cp "${SOURCE_SKILL}/SKILL.md" "${STAGING}/SKILL.md"
cp "${SOURCE_SKILL}/lifecycle.json" "${STAGING}/lifecycle.json"
mkdir -p "${STAGING}/references"
cp -R "${SOURCE_SKILL}/references/." "${STAGING}/references/"
for readme in README.md README.en.md; do
    if [[ -f "${SOURCE_ROOT}/${readme}" ]]; then
        cp "${SOURCE_ROOT}/${readme}" "${STAGING}/${readme}"
    fi
done
for asset in icon.png icon.svg; do
    [[ -f "${SOURCE_ROOT}/${asset}" ]] || fail "required logo asset is missing: ${asset}"
    cp "${SOURCE_ROOT}/${asset}" "${STAGING}/${asset}"
done

if [[ -z "$TMP_ROOT" ]]; then
    TMP_ROOT="$(mktemp -d)"
fi
(cd "$STAGING" && find . -type f ! -name "$RECEIPT_NAME" -print0) > "${TMP_ROOT}/managed-files"
write_receipt "$STAGING" "${TMP_ROOT}/managed-files"

if ! installation_issue "$STAGING" "$SOURCE_VERSION" "$SOURCE_COMMIT" "$SOURCE_REF" 1; then
    fail "staged installation failed validation: $ISSUE"
fi

if [[ -e "$TARGET" || -L "$TARGET" ]]; then
    if ! mv "$TARGET" "$BACKUP"; then
        fail "failed to back up the current installation"
    fi
    OLD_MOVED=1
fi
if ! mv "$STAGING" "$TARGET"; then
    fail "failed to activate the staged installation"
fi
STAGING=""
INSTALLED=1
printf 'Installed GodoMaster %s (%s) at %s\n' "$SOURCE_VERSION" "$SOURCE_COMMIT" "$TARGET"
