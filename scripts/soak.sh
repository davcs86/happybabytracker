#!/usr/bin/env bash
# The CI soak (plan 6 Task B12, OQ-10 (b); migration spec §7.3), on the API and UI images built from the commit, over
# Docker volumes made from the committed legacy fixtures (testdata/legacy), never real data. Adapted from commsgun's
# scripts/soak.sh. Tenant-owned. Needs Linux, bash 5, Go, the host's sqlite3 and a Docker daemon.
#   1. the import smoke's source (hbt-v12-full.db grown by testdata/import-smoke/grow.sql) imported with migrate
#      --import, --network none, at the manifest's API mem_limit and one CPU, its peak sampled (scripts/mem-sampler.sh)
#      and held under constants.ImportPeakMaxBytes, 75% of that limit (decision 25);
#   2. two synthetic parents created with the admin CLI's create-external; the admin is the one the import carried;
#   3. the API serves the import with its tasks, with --network none and every secret a dummy (a valid P-256 VAPID key
#      with the fake push sender, an LDAP directory that cannot answer); the UI shares its network namespace; each at
#      its manifest mem_limit (API 128m, UI 192m) and one CPU;
#   4. a load client (tools/soak) on --network container: plays the committed mix (tools/soak/mix.txt) as the
#      parents and the admin, signed in through the kit's CreateOIDCSession with the dummy internal token: kids and
#      grants, tracker writes, timeline reads, exports, a reminder armed for the API's tick, the admin's reads;
#   5. it passes when the client saw no error, both services served throughout, each peaked under 75% of its limit, a
#      reminder tick delivered (the fake sender, never a device), and no log holds a secret, username or kid name.
# Every container runs as 10001:10001 with a read-only root, no capabilities and no-new-privileges. Nothing in it can
# reach a provider, a device or a person: the services and the client share one network namespace with loopback only.
# Prints PASS and FAIL lines, counts and enumerated codes only: never a key, token, session, username or kid name.
#
#   soak.sh <api-image> <ui-image> <duration>
#
# SOAK_RATE (requests a second, default 4) tunes it.
set -euo pipefail

API_IMAGE="${1:?usage: soak.sh <api-image> <ui-image> <duration>}"
UI_IMAGE="${2:?usage: soak.sh <api-image> <ui-image> <duration>}"
DURATION="${3:?usage: soak.sh <api-image> <ui-image> <duration>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FIXTURES="${ROOT}/testdata/legacy"
GROW="${ROOT}/testdata/import-smoke/grow.sql"
SAMPLER="${ROOT}/scripts/mem-sampler.sh"
CONTRACT="${ROOT}/scripts/smoke-contract.sh"
RATE="${SOAK_RATE:-4}"
# The fixtures' identities' issuer (testdata/legacy/README.md), which the import holds them to.
ISSUER=https://auth.legacy.example
ORIGIN=https://soak.invalid
KIT_FILE=happybabytracker.db
PARENTS=2
HARDENED=(--read-only --cap-drop ALL --security-opt no-new-privileges --user 10001:10001)

case "$DURATION" in *[0-9][smh]) ;; *) echo "FAIL duration: give a Go duration such as 3m" >&2; exit 1 ;; esac
case "$RATE" in "" | *[!0-9.]* | .* | *.*.*) echo "FAIL SOAK_RATE must be a positive number" >&2; exit 1 ;; esac

random() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
P="hbt-soak-$(random 6)"
API="${P}-api"
UI="${P}-ui"
WORK="$(mktemp -d)"
chmod 0700 "$WORK"
SAMPLERS=()
FAILED=()

cleanup() {
  for s in "${SAMPLERS[@]}"; do kill "$s" 2>/dev/null || true; done
  docker ps -aq --filter "name=^${P}" | xargs -r docker rm -f >/dev/null 2>&1 || true
  docker volume ls -q --filter "name=^${P}-" | xargs -r docker volume rm >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

pass() { echo "PASS $1"; }

# fail stops the soak at a step every later one needs; check records a failed assertion, reported at the end on stdout
# in order, so one failure never hides the other measurements.
fail() {
  echo "FAIL $1${2:+: $2}" >&2
  # The API's log holds ids and codes only.
  docker logs "$API" 2>&1 | tail -n 50 | sed 's/^/api| /' >&2 || true
  exit 1
}
check() { # condition-status step detail
  if [ "$1" = 0 ]; then
    pass "$2"
  else
    echo "FAIL $2${3:+: $3}"
    FAILED+=("$2")
  fi
}

# Every secret of the run is in $WORK/secrets, one a line, so the logs can be searched for each.
secret() {
  local value
  value="$(random 24)"
  printf '%s\n' "$value" >>"${WORK}/secrets"
  printf '%s' "$value"
}

# put copies files from host directory $2 into volume $1, owned by 10001:10001 with their modes, through a container of
# the image that is created and never started.
put() {
  local v="$1" dir="$2" c
  shift 2
  c="${P}-put-$(random 3)"
  docker create --name "$c" -v "${v}:/data" "$API_IMAGE" >/dev/null
  tar -C "$dir" --owner=10001 --group=10001 --numeric-owner -cf - "$@" | docker cp -a - "${c}:/data" >/dev/null
  docker rm "$c" >/dev/null
}

q() { sqlite3 -readonly "$1" "$2"; }

# The tenant's own settings, as -e NAME=value for every docker run of the API image (scripts/smoke-contract.sh).
SMOKE_ENV=()
SMOKE_SERVICES=()
# shellcheck source-path=SCRIPTDIR source=smoke-contract.sh
. "$CONTRACT"
TENANT_ENV=()
for v in "${SMOKE_ENV[@]}"; do TENANT_ENV+=(-e "$v"); done

# summary reads the sampler's line $1 for one key.
field() { sed -n "s/.* $2=\([0-9]*\).*/\1/p" <<<"$1"; }

# --- 0. The images, the limits, the client ---------------------------------------------------------------------------
for image in "$API_IMAGE" "$UI_IMAGE"; do
  [ "$(docker inspect --format '{{.Config.User}}' "$image")" = 10001:10001 ] || fail "image user" "${image} not 10001:10001"
done
command -v sqlite3 >/dev/null || fail "sqlite3" "the host's sqlite3 grows the source; install it"
# Each service's limit (services.<name>.mem_limit of platform-tenant.yml) and the import's budget
# (api/internal/constants ImportPeakMaxBytes), which must be 75% of the API's (decision 25).
mib() { case "$1" in [1-9]*m) echo $((${1%m} * 1048576)) ;; *) fail "manifest" "mem_limit $1 is not in m" ;; esac }
API_MEMORY="$(cd "$ROOT" && go tool tenantkit manifest mem-limit api)" || fail "manifest" "services.api.mem_limit could not be read"
UI_MEMORY="$(cd "$ROOT" && go tool tenantkit manifest mem-limit ui)" || fail "manifest" "services.ui.mem_limit could not be read"
API_LIMIT="$(mib "$API_MEMORY")"
UI_LIMIT="$(mib "$UI_MEMORY")"
budget="$(sed -n 's/^[[:space:]]*ImportPeakMaxBytes[[:space:]]*=[[:space:]]*\([0-9]*\) << \([0-9]*\)$/\1 \2/p' \
  "${ROOT}/api/internal/constants/constants.go")"
[ -n "$budget" ] || fail "budget" "no ImportPeakMaxBytes = <n> << <m> in api/internal/constants/constants.go"
BUDGET=$((${budget% *} << ${budget#* }))
[ "$((BUDGET * 4))" = "$((API_LIMIT * 3))" ] || fail "budget" "ImportPeakMaxBytes (${BUDGET}) is not 75% of ${API_MEMORY}"
pass "the API runs at ${API_MEMORY} (the import's budget ImportPeakMaxBytes, $((BUDGET >> 20)) MiB), the UI at ${UI_MEMORY}"
mkdir -m 0755 "${WORK}/bin" "${WORK}/client"
(cd "$ROOT" && CGO_ENABLED=0 go build -trimpath -o "${WORK}/bin/soak" ./tools/soak) || fail "tools/soak" "does not build"
cp "${ROOT}/tools/soak/mix.txt" "${WORK}/client/mix.txt"
pass "the load client builds"

# --- 1. The import, sampled -------------------------------------------------------------------------------------------
src="${WORK}/src"
mkdir -m 0755 "$src"
cp "${FIXTURES}/hbt-v12-full.db" "${src}/${KIT_FILE}"
sqlite3 -bail "${src}/${KIT_FILE}" <"$GROW" >"${WORK}/grow.out" || fail "legacy source" "grow.sql failed"
[ "$(grep -cv '^0|0|0$' "${WORK}/grow.out")" = 0 ] || fail "legacy source" "grow.sql left a broken foreign key"
chmod 0644 "${src}/${KIT_FILE}"
SRC="${src}/${KIT_FILE}"
LEGACY="${P}-legacy"
DATA="${P}-data"
docker volume create "$LEGACY" >/dev/null
docker volume create "$DATA" >/dev/null
put "$LEGACY" "$src" "$KIT_FILE"
IMPORT_ENV=(-e IMPORT_FROM=/legacy -e "IMPORT_FILE=${KIT_FILE}" -e "OIDC_ISSUER=${ISSUER}" -e AUTH_MODE=oidc)
# cli runs an API command hardened at the API's limit, with no network, over the data volume and the legacy source.
cli() {
  docker run --rm --network none "${HARDENED[@]}" --memory "$API_MEMORY" --cpus 1 -v "${DATA}:/data" \
    -v "${LEGACY}:/legacy:ro" "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" "$API_IMAGE" "$@" 2>&1
}
began=$SECONDS
docker run -d --name "${P}-import" --network none "${HARDENED[@]}" --memory "$API_MEMORY" --cpus 1 -v "${DATA}:/data" \
  -v "${LEGACY}:/legacy:ro" "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" "$API_IMAGE" migrate --import >/dev/null
"$SAMPLER" --interval 0.05 --once "${P}-import" >"${WORK}/import-sampler.out" &
SAMPLERS=("$!")
rc="$(docker wait "${P}-import")"
wait "${SAMPLERS[0]}" || true
SAMPLERS=()
out="$(docker logs "${P}-import" 2>&1)"
docker rm "${P}-import" >/dev/null
[ "$rc" = 0 ] || fail "import" "migrate --import exited ${rc}"
grep -qx "problems: 0" <<<"$out" || fail "import" "problems found"
grep -q '"msg":"import complete: marker written"' <<<"$out" || fail "import" "no line: import complete: marker written"
pass "the grown fixtures ($(q "$SRC" 'SELECT count(*) FROM kids') kids) are imported in $((SECONDS - began)) s with --network none"
line="$(cat "${WORK}/import-sampler.out")"
echo "$line"
bytes="$(field "$line" peak_bytes)"
samples="$(field "$line" samples)"
[ "${samples:-0}" -ge 20 ] || fail "import memory" "only ${samples:-0} samples; nothing was measured"
echo "import peak memory (anon + swap): $((bytes / 1048576)) MiB, $((bytes * 100 / API_LIMIT))% of ${API_MEMORY}"
check "$([ "$(field "$line" oom_kills)" = 0 ] && [ "$bytes" -lt "$BUDGET" ] && echo 0 || echo 1)" \
  "the import peaks under 75% of ${API_MEMORY} (ImportPeakMaxBytes)" "peak ${bytes} bytes, budget ${BUDGET}"

# --- 2. The users -----------------------------------------------------------------------------------------------------
# The admin the import carried, by its identity at the fixtures' issuer (hbt-v12-full.db renames no one).
read -r admin admin_subject < <(q "$SRC" "SELECT a.username, i.subject FROM admins a JOIN admin_identities i
  ON i.admin_id = a.id AND i.provider = '${ISSUER}' ORDER BY a.rowid LIMIT 1" | tr '|' ' ')
[ -n "${admin_subject:-}" ] || fail "users" "the source's admin has no identity at ${ISSUER}"
echo "admin ${admin} ${admin_subject}" >"${WORK}/client/users"
: >"${WORK}/names"
for n in $(seq 1 "$PARENTS"); do
  name="soak-$(random 4)-${n}"
  subject="$(random 16)"
  cli admin create-external "$name" --issuer "$ISSUER" --subject "$subject" >/dev/null || fail "users" "create-external refused"
  echo "parent ${name} ${subject}" >>"${WORK}/client/users"
  printf '%s\n%s\n' "$name" "$subject" >>"${WORK}/names"
done
chmod 0644 "${WORK}/client/"*
pass "${PARENTS} synthetic parents created with create-external; the admin is the import's"

# --- 3. Serve, with every secret a dummy ------------------------------------------------------------------------------
KEYS=""
for class in $(cd "$ROOT" && go tool tenantkit roles service-classes); do
  KEYS+="${KEYS:+,}\"${class}\":{\"key\":\"$(secret)\",\"class\":\"${class}\"}"
done
for service in "${SMOKE_SERVICES[@]}"; do KEYS+="${KEYS:+,}\"${service%%:*}\":{\"key\":\"$(secret)\",\"class\":\"${service#*:}\"}"; done
VAPID="$("${WORK}/bin/soak" vapid-key)" || fail "vapid key" "none made"
printf '%s\n' "$VAPID" >>"${WORK}/secrets"
TOKEN="$(secret)"
(
  umask 077
  printf '%s\n' "INTERNAL_API_TOKEN=${TOKEN}" "AUDIT_KEY=$(secret)" "VAPID_PRIVATE_KEY=${VAPID}" \
    "LDAP_BIND_PASSWORD=$(secret)" >"${WORK}/api.env"
  [ -z "$KEYS" ] || printf '%s\n' "SERVICE_KEYS={${KEYS}}" >>"${WORK}/api.env"
  printf '%s\n' "INTERNAL_API_TOKEN=${TOKEN}" API_BASE_URL=http://127.0.0.1:9210 "ORIGIN=${ORIGIN}" "OIDC_ISSUER=${ISSUER}" \
    OIDC_CLIENT_ID=soak "OIDC_CLIENT_SECRET=$(secret)" "SESSION_SEAL_KEY=$(secret)" AUTH_MODE=oidc >"${WORK}/ui.env"
  printf '%s\n' "INTERNAL_API_TOKEN=${TOKEN}" "OIDC_ISSUER=${ISSUER}" >"${WORK}/client.env"
)
# Web Push on with the fake sender (no DNS, dial or signature), and a directory that cannot answer (no network).
printf '%s\n' "VAPID_SUBJECT=${ORIGIN}" HBT_ALLOW_FAKE_PUSH=1 LDAP_URL=ldap://localhost:3890 \
  LDAP_BASE_DN=dc=soak,dc=invalid LDAP_BIND_DN=uid=soak,dc=soak,dc=invalid >"${WORK}/settings.env"
docker run -d --name "$API" --network none "${HARDENED[@]}" --memory "$API_MEMORY" --cpus 1 -v "${DATA}:/data" \
  -v "${LEGACY}:/legacy:ro" "${IMPORT_ENV[@]}" "${TENANT_ENV[@]}" --env-file "${WORK}/api.env" \
  --env-file "${WORK}/settings.env" "$API_IMAGE" >/dev/null
docker run -d --name "$UI" --network "container:${API}" "${HARDENED[@]}" --memory "$UI_MEMORY" --cpus 1 \
  --env-file "${WORK}/ui.env" "$UI_IMAGE" >/dev/null
"$SAMPLER" --interval 0.25 "$API" >"${WORK}/api-sampler.out" &
SAMPLERS+=("$!")
"$SAMPLER" --interval 0.25 "$UI" >"${WORK}/ui-sampler.out" &
SAMPLERS+=("$!")

# --- 4. Play the mix --------------------------------------------------------------------------------------------------
began=$SECONDS
set +e
docker run --rm --name "${P}-client" --network "container:${API}" "${HARDENED[@]}" --memory 64m \
  --env-file "${WORK}/client.env" -v "${WORK}/bin/soak:/soak:ro" -v "${WORK}/client:/client:ro" --entrypoint /soak \
  "$API_IMAGE" -mix /client/mix.txt -users /client/users -duration "$DURATION" -rate "$RATE" 2>&1 | tee "${WORK}/client.out"
rc="${PIPESTATUS[0]}"
set -e
took=$((SECONDS - began))
for s in "${SAMPLERS[@]}"; do kill -TERM "$s" 2>/dev/null || true; done
for s in "${SAMPLERS[@]}"; do wait "$s" || true; done
SAMPLERS=()
errors="$(sed -n 's/^soak: errors=\([0-9]*\)$/\1/p' "${WORK}/client.out")"
echo "soak errors: ${errors:-unknown} (in ${took} s)"
check "$([ "$rc" = 0 ] && [ "${errors:-}" = 0 ] && echo 0 || echo 1)" \
  "the load client played the mix for ${DURATION} with 0 errors and an expected answer in every class" "exit ${rc}"

# --- 5. The services, their memory, the reminder tick, the logs -------------------------------------------------------
for svc in api ui; do
  name="$API" limit="$API_LIMIT" memory="$API_MEMORY"
  [ "$svc" = api ] || name="$UI" limit="$UI_LIMIT" memory="$UI_MEMORY"
  state="$(docker inspect --format '{{.State.Running}} {{.RestartCount}} {{.State.OOMKilled}}' "$name")"
  check "$([ "$state" = "true 0 false" ] && echo 0 || echo 1)" "the ${svc} serves throughout" "running, restarts, OOM: ${state}"
  line="$(cat "${WORK}/${svc}-sampler.out")"
  echo "$line"
  bytes="$(field "$line" peak_bytes)"
  bad=""
  [ "$(field "$line" samples)" -ge 20 ] 2>/dev/null || bad="only $(field "$line" samples) samples"
  for k in restarts recreates oom_kills gaps; do [ "$(field "$line" "$k")" = 0 ] || bad="the sampler counted ${k}"; done
  if [ -z "$bad" ]; then
    echo "${svc} soak peak memory (anon + swap): $((bytes / 1048576)) MiB, $((bytes * 100 / limit))% of ${memory}"
    [ "$((bytes * 4))" -lt "$((limit * 3))" ] || bad="peak ${bytes} bytes, not under 75% of ${memory}"
  fi
  check "$([ -z "$bad" ] && echo 0 || echo 1)" "the ${svc} peaks under 75% of ${memory} through the soak" "$bad"
done

docker logs "$API" >"${WORK}/api.log" 2>&1
docker logs "$UI" >"${WORK}/ui.log" 2>&1
sent="$(grep -c '^{.*"msg":"delivery".*"outcome":"sent"' "${WORK}/api.log" || true)"
broken="$(grep -c '"msg":"reminder step failed"' "${WORK}/api.log" || true)"
echo "reminder deliveries sent (the fake push sender): ${sent}; reminder steps failed: ${broken}"
check "$([ "$sent" -ge 1 ] && [ "$broken" = 0 ] && echo 0 || echo 1)" \
  "a reminder tick delivers reminders (the fake sender), and no reminder step fails" "${sent} sent, ${broken} failed steps"

cat "${WORK}/api.log" "${WORK}/ui.log" >"${WORK}/logs"
leak=1
grep -qF -f "${WORK}/secrets" "${WORK}/logs" || leak=0
check "$leak" "logs hold no secret" "a key, token or password is logged"
leak=1
{ grep -qF -f "${WORK}/names" "${WORK}/logs" || grep -qF "Soak Kid" "${WORK}/logs"; } || leak=0
check "$leak" "logs hold no synthetic username, subject or kid name"

if [ "${#FAILED[@]}" -gt 0 ]; then
  echo "soak: ${#FAILED[@]} checks failed:"
  printf '  %s\n' "${FAILED[@]}"
  tail -n 50 "${WORK}/api.log" | sed 's/^/api| /'
  exit 1
fi
echo "soak: ok"
