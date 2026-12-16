#!/usr/bin/env bash
# The import as the runbook rehearses it and serve runs it at cutover (migration spec §7.2–7.3; Phase 6 Task B12), on
# the real API image, over Docker volumes made from the committed legacy fixtures (testdata/legacy, written by the
# legacy code), never real data. Adapted from commsgun's scripts/import-smoke.sh. Tenant-owned. Needs Linux, bash 5,
# Go, the host's sqlite3 and a Docker daemon.
#   1. one legacy source: hbt-v12-full.db grown by testdata/import-smoke/grow.sql with synthetic rows (three load kids,
#      three years of a heavy family's trackers, the capped tables at their limits: the importer's memory test's
#      source), put into a volume owned by 10001 and mounted read-only at /legacy;
#   2. migrate --import-check, with --network none: it prints "source schema_version 12", byte for byte, which the
#      runbook copies from this job's output;
#   3. migrate --import-check --directory against a test directory (scripts/directory.sh, the platform's pinned image,
#      itself with --network none): refused while a directory user is missing, then passing;
#   4. migrate --import with --network none, at the manifest's mem_limit (128m) and one CPU, its peak memory sampled
#      (scripts/mem-sampler.sh: cgroup anon + swap) and held under constants.ImportPeakMaxBytes (75% of 128m); the
#      counts are the source's; then --import-status, and the users as the admin CLI lists them;
#   5. the accounts fixture: --import-check and --import print exactly its README's renames (decision 21), and the
#      admin CLI lists its users by their kit names;
#   6. --import-status on a fresh volume: no marker, nothing created;
#   7. serve importing on its own (the directory pre-flight against the test directory), sampled under 75% of 128m
#      across a restart that imports nothing;
#   8. serve with the source gone and the marker present: ignored, the API serves;
#   9. the refusals source_missing, source_unknown, low_disk and source_changed: serve stays up on /healthz only.
# Every container runs as 10001:10001 with a read-only root, no capabilities and no-new-privileges.
# Prints PASS and FAIL lines, counts and enumerated codes only: never a key, password or token.
set -euo pipefail

IMAGE="${1:?usage: import-smoke.sh <api-image>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FIXTURES="${ROOT}/testdata/legacy"
GROW="${ROOT}/testdata/import-smoke/grow.sql"
SAMPLER="${ROOT}/scripts/mem-sampler.sh"
DIRECTORY="${ROOT}/scripts/directory.sh"
CONTRACT="${ROOT}/scripts/smoke-contract.sh"
# What migrate --import-check prints for the one source the importer accepts (api/internal/legacy Identify; the kit's
# importer.CheckOnly). The runbook quotes this line; never change one without the other.
SOURCE_LINE="source schema_version 12"
# The fixtures' identities' issuer (testdata/legacy/README.md), which the importer holds them to (5a OQ-20).
ISSUER=https://auth.legacy.example
TENANT=happybabytracker
KIT_FILE=happybabytracker.db
PORT=9210
HARDENED=(--read-only --cap-drop ALL --security-opt no-new-privileges --user 10001:10001)
IMPORT_ENV=(-e IMPORT_FROM=/legacy -e "IMPORT_FILE=${KIT_FILE}" -e "OIDC_ISSUER=${ISSUER}" -e AUTH_MODE=oidc)

random() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
P="hbt-import-smoke-$(random 6)"
WORK="$(mktemp -d)"
chmod 0700 "$WORK"
CURRENT=""
SAMPLING=""
: >"${WORK}/logs"

cleanup() {
  [ -z "$SAMPLING" ] || kill "$SAMPLING" 2>/dev/null || true
  docker ps -aq --filter "name=^${P}" | xargs -r docker rm -f >/dev/null 2>&1 || true
  [ ! -f "${WORK}/directory/container" ] || bash "$DIRECTORY" stop "${WORK}/directory"
  docker volume ls -q --filter "name=^${P}-" | xargs -r docker volume rm >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

pass() { echo "PASS $1"; }

fail() {
  echo "FAIL $1${2:+: $2}" >&2
  # The API's log holds codes and counts only.
  [ -z "$CURRENT" ] || docker logs "$CURRENT" >&2 || true
  # The kernel's OOM-killer lines, if the runner lets us read them, tell a cgroup kill from any other SIGKILL.
  sudo -n dmesg 2>/dev/null | grep -iE 'oom|killed process' | tail -n 20 | sed 's/^/kernel| /' >&2 || true
  exit 1
}

# Every secret of the run is in $WORK/secrets, one a line, so the logs can be searched for each.
secret() {
  local value
  value="$(random 24)"
  printf '%s\n' "$value" >>"${WORK}/secrets"
  printf '%s' "$value"
}

# volume creates a volume and prints its name. The first container to mount it at /data (the image's, owned by 10001)
# gives it that owner.
volume() {
  local v="${P}-$1"
  docker volume create "$v" >/dev/null
  echo "$v"
}

# put copies files from host directory $2 into volume $1, owned by 10001:10001 with their modes, through a container of
# the image that is created and never started.
put() {
  local v="$1" dir="$2" c
  shift 2
  c="${P}-put-$(random 3)"
  docker create --name "$c" -v "${v}:/data" "$IMAGE" >/dev/null
  tar -C "$dir" --owner=10001 --group=10001 --numeric-owner -cf - "$@" | docker cp -a - "${c}:/data" >/dev/null
  docker rm "$c" >/dev/null
}

# files lists what volume $1 holds, one path a line, through a container that is created and never started.
files() {
  local c
  c="${P}-ls-$(random 3)"
  docker create --name "$c" -v "$1:/data" "$IMAGE" >/dev/null
  docker cp "${c}:/data" - | tar -tf - | grep -vx 'data/' || true
  docker rm "$c" >/dev/null
}

# legacy_dir makes a host directory holding one legacy source, $KIT_FILE, from fixture $2 (grown when $3 is grow), and
# prints its path; volume $1 gets the source.
legacy_dir() {
  local d="${WORK}/src-$1"
  mkdir -p "$d"
  cp "${FIXTURES}/$2" "${d}/${KIT_FILE}"
  if [ "${3:-}" = grow ]; then
    sqlite3 -bail "${d}/${KIT_FILE}" <"$GROW" >"${WORK}/grow.out" || fail "legacy source" "grow.sql failed"
    [ "$(grep -cv '^0|0|0$' "${WORK}/grow.out")" = 0 ] || fail "legacy source" "grow.sql left a broken foreign key"
  fi
  [ "$(sqlite3 "${d}/${KIT_FILE}" 'PRAGMA integrity_check')" = ok ] || fail "legacy source" "the source is not intact"
  chmod 0644 "${d}/${KIT_FILE}"
  echo "$d"
}

q() { sqlite3 -readonly "$1" "$2"; }

# The tenant's own settings, as -e NAME=value for every docker run of the API image (scripts/smoke-contract.sh, which
# scripts/smoke.sh reads too); an entry's value is never printed.
SMOKE_ENV=()
SMOKE_SERVICES=()
# shellcheck source-path=SCRIPTDIR source=smoke-contract.sh
. "$CONTRACT"
TENANT_ENV=()
for v in "${SMOKE_ENV[@]}"; do TENANT_ENV+=(-e "$v"); done

# kit runs the API image's command, hardened at the manifest's mem_limit and one CPU, over data volume $1 and legacy
# volume $2 (read-only), with the extra docker options up to --, and prints its stdout and stderr. On a non-zero exit it
# also writes to stderr the exit code, Docker's OOMKilled and Error for the container, and the output's last 20 lines,
# which hold codes and counts only: the caller captures stdout, so without these a kill (137) leaves no trace in the
# job's log.
kit() {
  local data="$1" legacy="$2" opts=() name rc=0
  shift 2
  while [ "$1" != -- ]; do
    opts+=("$1")
    shift
  done
  shift
  name="${P}-kit-$(random 4)"
  docker run --name "$name" "${HARDENED[@]}" --memory "$MEMORY" --cpus 1 -v "${data}:/data" -v "${legacy}:/legacy:ro" \
    "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" "${opts[@]}" "$IMAGE" "$@" >"${WORK}/kit.out" 2>&1 || rc=$?
  cat "${WORK}/kit.out"
  cat "${WORK}/kit.out" >>"${WORK}/logs"
  if [ "$rc" != 0 ]; then
    {
      echo "kit: $* exited ${rc}; $(docker inspect --format 'oom_killed={{.State.OOMKilled}} error={{json .State.Error}}' \
        "$name" 2>&1)"
      tail -n 20 "${WORK}/kit.out" | sed 's/^/kit|   /'
    } >&2
  fi
  docker rm "$name" >/dev/null 2>&1 || true
  return "$rc"
}

# sample starts the sampler on container $1; peak stops it and checks what it saw against ImportPeakMaxBytes.
sample() {
  "$SAMPLER" --interval 0.05 "$@" >"${WORK}/sampler.out" &
  SAMPLING=$!
}
peak() { # step restarts-expected
  local line bytes samples restarts ooms
  if [ -n "$SAMPLING" ]; then
    kill -TERM "$SAMPLING" 2>/dev/null || true
    wait "$SAMPLING" || true
    SAMPLING=""
  fi
  line="$(cat "${WORK}/sampler.out")"
  echo "$line"
  bytes="$(sed -n 's/.* peak_bytes=\([0-9]*\) .*/\1/p' <<<"$line")"
  samples="$(sed -n 's/.* samples=\([0-9]*\) .*/\1/p' <<<"$line")"
  restarts="$(sed -n 's/.* restarts=\([0-9]*\) .*/\1/p' <<<"$line")"
  ooms="$(sed -n 's/.* oom_kills=\([0-9]*\) .*/\1/p' <<<"$line")"
  # Fail closed: a run over before the sampler read it measured nothing.
  [ "${samples:-0}" -ge 20 ] || fail "$1 memory" "only ${samples:-0} samples; nothing was measured"
  [ "${restarts:-}" = "$2" ] || fail "$1 memory" "the sampler saw ${restarts:-no} restarts, not $2"
  [ "${ooms:-}" = 0 ] || fail "$1 memory" "${ooms:-unknown} OOM kills"
  echo "$1 peak memory (anon + swap): $((bytes / 1048576)) MiB, $((bytes * 100 / LIMIT))% of ${MEMORY}"
  [ "$bytes" -lt "$BUDGET" ] || fail "$1 memory" "peak ${bytes} bytes, not under ImportPeakMaxBytes (${BUDGET})"
  pass "$1 peaks under 75% of ${MEMORY} (ImportPeakMaxBytes)"
}

# --- 0. The image, the limits, the settings ----------------------------------------------------------------------
[ "$(docker inspect --format '{{.Config.User}}' "$IMAGE")" = 10001:10001 ] || fail "image user" "not 10001:10001"
command -v sqlite3 >/dev/null || fail "sqlite3" "the host's sqlite3 builds the source; install it"
# The limit the edge runs the API at (services.api.mem_limit of platform-tenant.yml), and the import's budget
# (api/internal/constants ImportPeakMaxBytes), which must be 75% of it (decision 25).
MEMORY="$(cd "$ROOT" && go tool tenantkit manifest mem-limit api)" || fail "manifest" "services.api.mem_limit could not be read"
case "$MEMORY" in [1-9]*m) LIMIT=$((${MEMORY%m} * 1048576)) ;; *) fail "manifest" "mem_limit ${MEMORY} is not in m" ;; esac
budget="$(sed -n 's/^[[:space:]]*ImportPeakMaxBytes[[:space:]]*=[[:space:]]*\([0-9]*\) << \([0-9]*\)$/\1 \2/p' \
  "${ROOT}/api/internal/constants/constants.go")"
[ -n "$budget" ] || fail "budget" "no ImportPeakMaxBytes = <n> << <m> in api/internal/constants/constants.go"
BUDGET=$((${budget% *} << ${budget#* }))
[ "$((BUDGET * 4))" = "$((LIMIT * 3))" ] || fail "budget" "ImportPeakMaxBytes (${BUDGET}) is not 75% of ${MEMORY}"
pass "the API runs at ${MEMORY}; the import's budget is ImportPeakMaxBytes, $((BUDGET >> 20)) MiB, 75% of it"
# serve needs SERVICE_KEYS while api/acl/roles.yaml declares service_classes: a throwaway key of each class, as
# scripts/smoke.sh gives it (none today: happybabytracker declares no service class).
CLASSES="$(cd "$ROOT" && go tool tenantkit roles service-classes)" || fail "roles" "the service classes could not be read"
KEYS=""
for class in $CLASSES; do KEYS+="${KEYS:+,}\"${class}\":{\"key\":\"$(secret)\",\"class\":\"${class}\"}"; done
# And one of each service the contract's SMOKE_SERVICES names (name:class; scripts/smoke.sh checks the entries).
for service in "${SMOKE_SERVICES[@]}"; do
  KEYS+=",\"${service%%:*}\":{\"key\":\"$(secret)\",\"class\":\"${service#*:}\"}"
done
(
  umask 077
  printf '%s\n' "INTERNAL_API_TOKEN=$(secret)" "AUDIT_KEY=$(secret)" >"${WORK}/serve.env"
  [ -z "$KEYS" ] || printf '%s\n' "SERVICE_KEYS={${KEYS}}" >>"${WORK}/serve.env"
)

# --- 1. The legacy source ----------------------------------------------------------------------------------------
src="$(legacy_dir legacy hbt-v12-full.db grow)"
SRC="${src}/${KIT_FILE}"
[ "$(q "$SRC" "SELECT value FROM meta WHERE key = 'schema_version'")" = 12 ] || fail "legacy source" "not schema_version 12"
size="$(stat -c %s "$SRC")"
legacy="$(volume legacy)"
put "$legacy" "$src" "$KIT_FILE"
pass "the legacy source is hbt-v12-full.db grown to $(q "$SRC" 'SELECT count(*) FROM kids') kids, ${size} bytes, read-only at /legacy"
# The rehearsal checks free disk is at least four times the source; the import needs three and a margin.
root="$(docker info --format '{{.DockerRootDir}}')"
free="$(df -PB1 "$root" 2>/dev/null | awk 'NR == 2 { print $4 }')" || free=""
if [ -n "$free" ] && [ "$free" -lt $((4 * size)) ]; then
  fail "disk" "$((free >> 20)) MiB free under ${root}, under four times the source"
fi

# expected prints what --import must report for source $1: every carried table's rows as the source has them; the
# parents' profiles; the admins and parents as users; their identities, the local one now under the user's id; a
# directory role for each enabled user with an external identity, an assigned role for each user without one; the
# grants from kid_access. sessions and meta are not carried (OQ-4, OQ-8).
expected() {
  local t
  for t in $(q "$1" "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite\_%' ESCAPE '\\' AND name NOT IN ('admins', 'parents',
    'identities', 'admin_identities', 'kid_access', 'sessions', 'meta') ORDER BY name"); do
    echo "rows ${t}: $(q "$1" "SELECT count(*) FROM \"${t}\"")"
  done
  q "$1" "SELECT 'rows profiles: ' || count(*) FROM parents;
    SELECT 'rows users: ' || ((SELECT count(*) FROM admins) + (SELECT count(*) FROM parents));
    SELECT 'rows identities: ' || ((SELECT count(*) FROM admin_identities) + (SELECT count(*) FROM identities));
    SELECT 'rows directory_roles: ' ||
      ((SELECT count(*) FROM admins a WHERE EXISTS (SELECT 1 FROM admin_identities i WHERE i.admin_id = a.id
        AND i.provider != 'local')) +
       (SELECT count(*) FROM parents p WHERE p.disabled = 0 AND EXISTS (SELECT 1 FROM identities i
        WHERE i.parent_id = p.id AND i.provider != 'local')));
    SELECT 'rows assignments: ' ||
      ((SELECT count(*) FROM admins a WHERE NOT EXISTS (SELECT 1 FROM admin_identities i WHERE i.admin_id = a.id
        AND i.provider != 'local')) +
       (SELECT count(*) FROM parents p WHERE NOT EXISTS (SELECT 1 FROM identities i WHERE i.parent_id = p.id
        AND i.provider != 'local')));
    SELECT 'rows grants: ' || count(*) FROM kid_access;"
}
expected "$SRC" | sort >"${WORK}/expected"
# The source's enabled directory users, in the import's order (admins, then parents, by rowid): "<role> <id> <subject>".
q "$SRC" "SELECT 'admin', a.id, i.subject FROM admins a JOIN admin_identities i ON i.admin_id = a.id
    AND i.provider != 'local' ORDER BY a.rowid, i.rowid;
  SELECT 'parent', p.id, i.subject FROM parents p JOIN identities i ON i.parent_id = p.id AND i.provider != 'local'
    WHERE p.disabled = 0 ORDER BY p.rowid, i.rowid" | tr '|' ' ' >"${WORK}/directory-users"
[ "$(q "$SRC" "SELECT count(*) FROM (SELECT provider FROM identities UNION ALL SELECT provider FROM admin_identities)
  WHERE provider NOT IN ('local', '${ISSUER}')")" = 0 ] || fail "legacy source" "an identity's issuer is not ${ISSUER}"

# --- 2. --import-check ---------------------------------------------------------------------------------------------
data="$(volume data)"
out="$(kit "$data" "$legacy" --network none -- migrate --import-check)" || fail "import-check" "exit $?"
grep -qxF "$SOURCE_LINE" <<<"$out" || fail "import-check" "no line, byte for byte: ${SOURCE_LINE}"
grep -qx "problems: 0" <<<"$out" || fail "import-check" "problems found"
if grep -q '^renamed: ' <<<"$out"; then fail "import-check" "hbt-v12-full.db renames no one, but renamed: lines were printed"; fi
echo "migrate --import-check printed: $(grep -xF "$SOURCE_LINE" <<<"$out")"
pass "migrate --import-check prints '${SOURCE_LINE}' with no problem"

# --- 3. --import-check --directory --------------------------------------------------------------------------------
DIR="${WORK}/directory"
bash "$DIRECTORY" start "$DIR" "$TENANT" --network none
bash "$DIRECTORY" attribute "$DIR"
DC="$(sed -n 's/^DIRECTORY_CONTAINER=//p' "${DIR}/directory.env")"
# The directory's settings for the API, its CA where the API reads it; the bind password stays in env files.
(
  umask 077
  grep -E '^LDAP_(URL|BASE_DN|BIND_DN|BIND_PASSWORD)=' "${DIR}/directory.env"
  echo LDAP_CA_FILE=/ldap/ca.pem
) >"${WORK}/ldap.env"
sed -n 's/^LDAP_BIND_PASSWORD=//p' "${DIR}/directory.env" >>"${WORK}/secrets"
LDAP=(--env-file "${WORK}/ldap.env" -v "${DIR}/ca.pem:/ldap/ca.pem:ro")

# set_sub writes person $1's sso-sub as the platform does (directory.sh set-sub takes UUIDs only; the fixture's
# subjects are sub-<username>), with the directory administrator's token by environment.
# shellcheck disable=SC2016 # GraphQL variables are written $name: single quotes keep them from the shell
set_sub() {
  case "$2" in "" | *[!a-z0-9-]*) fail "directory" "a subject outside [a-z0-9-]" ;; esac
  printf '{"query":"mutation($u: UpdateUserInput!){updateUser(user: $u){ok}}","variables":{"u":{"id":"%s","insertAttributes":[{"name":"sso-sub","value":["%s"]}]}}}' \
    "$1" "$2" | LLDAP_TOKEN="$(cat "${DIR}/token")" docker exec -i -e LLDAP_TOKEN "$DC" sh -c \
    'curl -fsS -H "Content-Type: application/json" -H "Authorization: Bearer $LLDAP_TOKEN" --data-binary @- http://127.0.0.1:17170/api/graphql' |
    grep -q '"ok":true' || fail "directory" "the sso-sub could not be written"
}
# add_person adds the source's n-th enabled directory user: in sso_people, the tenant's group and its role's group
# (happybabytracker-admin or happybabytracker-parent, never both: roles.yaml's exclusive), with its subject as sso-sub.
add_person() {
  local role sub
  read -r role _ sub < <(sed -n "${1}p" "${WORK}/directory-users")
  [ -n "${sub:-}" ] || fail "directory" "the source has no enabled directory user $1"
  bash "$DIRECTORY" person "$DIR" "person-$1" sso_people "$TENANT" "${TENANT}-${role}" >/dev/null
  set_sub "person-$1" "$sub"
}
directory_users="$(wc -l <"${WORK}/directory-users")"
[ "$directory_users" -ge 2 ] || fail "directory" "the source has fewer than two enabled directory users"
[ "$(awk '$1 == "admin"' "${WORK}/directory-users" | wc -l)" -ge 1 ] || fail "directory" "the source's admin has no SSO identity"
# Every directory user but the second, who is the one missing.
for n in $(seq 1 "$directory_users"); do [ "$n" = 2 ] || add_person "$n"; done
missing="$(awk 'NR == 2 { print $2 }' "${WORK}/directory-users")"
check_dir() { kit "$data" "$legacy" --network "container:${DC}" "${LDAP[@]}" -- migrate --import-check --directory; }
if out="$(check_dir)"; then fail "import-check --directory" "passed with a directory user missing"; fi
grep -qx "directory pre-flight" <<<"$out" || fail "import-check --directory" "no directory pre-flight ran"
grep -qx "rows directory_mismatched: 1" <<<"$out" || fail "import-check --directory" "not one mismatch counted"
grep -qx "directory_unresolved ${missing}" <<<"$out" || fail "import-check --directory" "the missing user is not the one named"
grep -q "refused: directory_mismatch" <<<"$out" || fail "import-check --directory" "not refused directory_mismatch"
pass "migrate --import-check --directory refuses directory_mismatch while a directory user is missing"
add_person 2
out="$(check_dir)" || fail "import-check --directory" "refused with every directory user present"
grep -qxF "$SOURCE_LINE" <<<"$out" || fail "import-check --directory" "no line, byte for byte: ${SOURCE_LINE}"
[ "$(sed -n '/^directory pre-flight$/,$p' <<<"$out" | grep -cx 'problems: 0')" = 1 ] ||
  fail "import-check --directory" "the directory pre-flight found problems"
pass "migrate --import-check --directory passes against the test directory (${directory_users} directory users)"

# --- 4. --import, sampled ------------------------------------------------------------------------------------------
began=$SECONDS
docker run -d --name "${P}-import" --network none "${HARDENED[@]}" --memory "$MEMORY" --cpus 1 -v "${data}:/data" \
  -v "${legacy}:/legacy:ro" "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" "$IMAGE" migrate --import >/dev/null
CURRENT="${P}-import"
sample --once "$CURRENT"
rc="$(docker wait "$CURRENT")"
took=$((SECONDS - began))
out="$(docker logs "$CURRENT" 2>&1)"
printf '%s\n' "$out" >>"${WORK}/logs"
[ "$rc" = 0 ] || fail "import" "migrate --import exited ${rc}"
peak "migrate --import" 0
docker rm "$CURRENT" >/dev/null
CURRENT=""
if ! diff <(grep '^rows ' <<<"$out" | sort) "${WORK}/expected" >"${WORK}/diff"; then
  sed 's/^/counts| /' "${WORK}/diff" >&2
  fail "import" "the counts are not the source's"
fi
grep -qx "problems: 0" <<<"$out" || fail "import" "problems found"
grep -q '"msg":"import complete: marker written"' <<<"$out" || fail "import" "no line: import complete: marker written"
grep -qx "directory pre-flight: skipped, no directory settings (LDAP_URL)" <<<"$out" ||
  fail "import" "the directory pre-flight was not skipped without the directory's settings"
if grep -q '^renamed: ' <<<"$out"; then fail "import" "hbt-v12-full.db renames no one, but renamed: lines were printed"; fi
pass "migrate --import carries every row in ${took} s: $(grep '^rows ' <<<"$out" | sed 's/^rows //' | paste -sd, - | sed 's/,/, /g')"
out="$(kit "$data" "$legacy" --network none -- migrate --import-status)" || fail "import-status" "exit $?"
[ "$(head -n 1 <<<"$out")" = "marker present" ] || fail "import-status" "no marker after the import"
pass "migrate --import-status: marker present"
# admin list's lines other than its header and the JSON log lines are users: their usernames.
listed() { kit "$1" "$2" --network none -- admin list | grep -v -e '^{' -e '^USERNAME' | awk '{ print $1 }' | sort; }
[ "$(listed "$data" "$legacy")" = "$(q "$SRC" 'SELECT username FROM admins UNION ALL SELECT username FROM parents' | sort)" ] ||
  fail "import" "the kit's usernames are not the source's"
pass "the admin CLI lists the source's $(q "$SRC" 'SELECT (SELECT count(*) FROM admins) + (SELECT count(*) FROM parents)') users"
docker volume rm "$data" >/dev/null

# --- 5. The accounts fixture's renames -----------------------------------------------------------------------------
# Its README's table (testdata/legacy/README.md, hbt-v12-accounts.db), in its (rowid) order: "<username> <kit name>".
awk -F'|' '
  /^## `hbt-v12-accounts.db`/ { t = 1; next }
  /^## / { t = 0 }
  t && /^\| `/ {
    out = ""
    for (i = 2; i <= 9; i += 7) {
      v = $i
      if (match(v, /`[^`]*`/)) v = substr(v, RSTART + 1, RLENGTH - 2)
      out = out (out == "" ? "" : " ") v
    }
    print out
  }' "${FIXTURES}/README.md" >"${WORK}/accounts"
awk '$1 != $2 { print "renamed: " $1 " -> " $2 }' "${WORK}/accounts" >"${WORK}/renames"
[ -s "${WORK}/renames" ] || fail "accounts fixture" "its README's table renames no one"
accounts_src="$(legacy_dir accounts hbt-v12-accounts.db)"
[ "$(wc -l <"${WORK}/accounts")" = "$(q "${accounts_src}/${KIT_FILE}" 'SELECT (SELECT count(*) FROM admins) + (SELECT count(*) FROM parents)')" ] ||
  fail "accounts fixture" "its README's table does not list every user"
accounts="$(volume accounts)"
put "$accounts" "$accounts_src" "$KIT_FILE"
accounts_data="$(volume accounts-data)"
renames() { # step output
  [ "$(grep '^renamed: ' <<<"$2" || true)" = "$(cat "${WORK}/renames")" ] ||
    fail "$1" "the renamed: lines are not the README's $(wc -l <"${WORK}/renames") renames, in order"
}
out="$(kit "$accounts_data" "$accounts" --network none -- migrate --import-check)" || fail "accounts import-check" "exit $?"
grep -qxF "$SOURCE_LINE" <<<"$out" || fail "accounts import-check" "no line, byte for byte: ${SOURCE_LINE}"
grep -qx "problems: 0" <<<"$out" || fail "accounts import-check" "problems found"
renames "accounts import-check" "$out"
out="$(kit "$accounts_data" "$accounts" --network none -- migrate --import)" || fail "accounts import" "exit $?"
expected "${accounts_src}/${KIT_FILE}" | sort >"${WORK}/accounts-expected"
diff <(grep '^rows ' <<<"$out" | sort) "${WORK}/accounts-expected" >/dev/null || fail "accounts import" "the counts are not the source's"
grep -qx "problems: 0" <<<"$out" || fail "accounts import" "problems found"
renames "accounts import" "$out"
[ "$(listed "$accounts_data" "$accounts")" = "$(awk '{ print $2 }' "${WORK}/accounts" | sort)" ] ||
  fail "accounts import" "the kit's usernames are not the README's kit names"
pass "hbt-v12-accounts.db: --import-check and --import print its README's $(wc -l <"${WORK}/renames") renames; the admin CLI lists its kit names"
docker volume rm "$accounts_data" "$accounts" >/dev/null

# --- 6. --import-status on a fresh volume --------------------------------------------------------------------------
blank="$(volume blank)"
empty="$(volume empty)"
out="$(kit "$blank" "$empty" --network none -- migrate --import-status)" || fail "import-status" "exit $?"
[ "$(head -n 1 <<<"$out")" = "no marker" ] || fail "import-status" "a fresh volume has a marker"
[ -z "$(files "$blank")" ] || fail "import-status" "it created files on a fresh volume"
pass "migrate --import-status on a fresh volume prints no marker and creates nothing"

# --- 7. serve imports on its own, sampled across a restart --------------------------------------------------------
# get prints "<status> <body>" of GET $1 from inside the directory's network namespace, which serve shares.
get() {
  local out body
  out="$(docker exec "$DC" curl -s --max-time 5 -w '\n%{http_code}' "$1" 2>/dev/null || true)"
  body="${out%$'\n'*}"
  printf '%s %s' "${out##*$'\n'}" "${body%$'\n'}"
}
until_status() { # url status step seconds
  local _ got
  for _ in $(seq 1 $((${4:-30} * 2))); do
    got="$(get "$1")"
    if [ "${got%% *}" = "$2" ]; then
      BODY="${got#* }"
      return 0
    fi
    sleep 0.5
  done
  fail "$3" "GET $1 never answered $2 within ${4:-30} s (last: ${got})"
}
serve() { # legacy, then docker options: the data volume's mount, any other
  local legacy="$1"
  shift
  if [ -n "$CURRENT" ]; then
    docker logs "$CURRENT" >>"${WORK}/logs" 2>&1 || true
    docker rm -f "$CURRENT" >/dev/null 2>&1 || true
  fi
  CURRENT="${P}-serve-$(random 3)"
  docker run -d --name "$CURRENT" --network "container:${DC}" "${HARDENED[@]}" --memory "$MEMORY" --cpus 1 \
    -v "${legacy}:/legacy:ro" "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" --env-file "${WORK}/serve.env" "${LDAP[@]}" "$@" \
    "$IMAGE" >/dev/null
}
log_count() { docker logs "$CURRENT" 2>&1 | grep -c "$1" || true; }
HEALTHZ="http://127.0.0.1:${PORT}/healthz"
served="$(volume serve)"
began=$SECONDS
serve "$legacy" -v "${served}:/data"
sample "$CURRENT"
until_status "$HEALTHZ" 200 "serve import" 600
took=$((SECONDS - began))
[ "$(log_count '"msg":"import complete: marker written"')" = 1 ] || fail "serve import" "not one line: import complete: marker written"
docker restart "$CURRENT" >/dev/null
until_status "$HEALTHZ" 200 "restart"
[ "$(log_count '"msg":"import complete: marker written"')" = 1 ] || fail "restart" "the restart imported again"
[ "$(log_count '"msg":"import refused"')" = 0 ] || fail "restart" "an import was refused"
peak "serve import and restart" 1
pass "serve imports once in ${took} s, with the directory pre-flight, and a restart imports nothing"

# --- 8. The source gone, the marker present ------------------------------------------------------------------------
serve "$empty" -v "${served}:/data"
until_status "$HEALTHZ" 200 "source gone"
[ "$(log_count 'import source is missing; the marker is present, so it is ignored')" = 1 ] ||
  fail "source gone" "no line saying the missing source is ignored"
pass "with the marker present a missing source is ignored and the API serves"
docker logs "$CURRENT" >>"${WORK}/logs" 2>&1 || true
docker rm -f "$CURRENT" >/dev/null
CURRENT=""
docker volume rm "$served" >/dev/null

# --- 9. Refusals ---------------------------------------------------------------------------------------------------
refused() {
  local code="$1" got
  until_status "$HEALTHZ" 503 "$code"
  [ "$BODY" = "{\"status\":\"unavailable\",\"reason\":\"${code}\"}" ] || fail "$code" "/healthz answered ${BODY}"
  [ "$(docker inspect --format '{{.State.Running}}' "$CURRENT")" = true ] || fail "$code" "serve exited"
  got="$(get "http://127.0.0.1:${PORT}/")"
  [ "${got%% *}" = 404 ] || fail "$code" "/ answered ${got%% *}, want 404"
  [ "$(log_count "\"msg\":\"import refused\".*\"reason\":\"${code}\"")" = 1 ] || fail "$code" "not one import refused line"
  pass "${code}: serve stays up on /healthz only (503 ${code}), everything else 404, one log line"
}
missing_data="$(volume missing)"
serve "$empty" -v "${missing_data}:/data"
refused source_missing

small_src="$(legacy_dir small hbt-v12-full.db)"
small="$(volume small)"
put "$small" "$small_src" "$KIT_FILE"
unknown_src="$(legacy_dir unknown hbt-v12-full.db)"
sqlite3 "${unknown_src}/${KIT_FILE}" "UPDATE meta SET value = '13' WHERE key = 'schema_version'"
unknown="$(volume unknown)"
put "$unknown" "$unknown_src" "$KIT_FILE"
unknown_data="$(volume unknown-data)"
serve "$unknown" -v "${unknown_data}:/data"
refused source_unknown

serve "$small" --tmpfs /data:size=16m,uid=10001,gid=10001,mode=0700
refused low_disk

changed_data="$(volume changed-data)"
kit "$changed_data" "$small" --network none -- migrate --import >/dev/null || fail "source_changed" "the import of the source exited $?"
sqlite3 "${small_src}/${KIT_FILE}" "UPDATE kids SET name = name || ' changed'"
put "$small" "$small_src" "$KIT_FILE"
serve "$small" -v "${changed_data}:/data"
refused source_changed
docker logs "$CURRENT" >>"${WORK}/logs" 2>&1 || true
docker rm -f "$CURRENT" >/dev/null
CURRENT=""

if grep -qF -f "${WORK}/secrets" "${WORK}/logs"; then fail "logs hold no secret" "a key, token or password is logged"; fi
pass "logs hold no secret"

echo "import-smoke: ok"
