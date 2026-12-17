#!/usr/bin/env bash
# Runs the API and UI images together, hardened as the edge runs them at platform-tenant.yml's memory limits, and
# asserts happybabytracker's public contract end to end: the parts of eed1177's scripts/smoke.sh the plan keeps on the
# kit images (the service worker and the manifest, the three health paths, an invite link, the PDF download).
# Tenant-owned. The shared settings are scripts/smoke-contract.sh's.
# A check marked pending needs a page a later task adds (B9); it fails until that page is here, and the run fails.
# Prints PASS and FAIL lines and enumerated outcomes only: never a token, password or session.
# Needs Linux, bash, curl, perl, Go and a Docker daemon.
set -euo pipefail

API_IMAGE="${1:?usage: contract-smoke.sh <api-image> <ui-image>}"
UI_IMAGE="${2:?usage: contract-smoke.sh <api-image> <ui-image>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONTRACT="${ROOT}/scripts/smoke-contract.sh"
GOLDENS="${ROOT}/testdata/goldens/ui"

[ -f "$CONTRACT" ] || { echo "FAIL contract: ${CONTRACT} is missing" >&2; exit 1; }
SMOKE_ENV=()
# shellcheck source-path=SCRIPTDIR source=smoke-contract.sh
. "$CONTRACT"
TENANT_ENV=()
for v in "${SMOKE_ENV[@]}"; do
  case "${v%%=*}" in
  "$v" | "" | [!A-Za-z_]* | *[!A-Za-z0-9_]*)
    echo "FAIL contract: SMOKE_ENV in ${CONTRACT} has an entry that is not NAME=value" >&2
    exit 1
    ;;
  PUBLIC_ORIGIN) PUBLIC_ORIGIN="${v#*=}" ;;
  esac
  TENANT_ENV+=(-e "$v")
done
[ -n "${PUBLIC_ORIGIN:-}" ] || { echo "FAIL contract: SMOKE_ENV sets no PUBLIC_ORIGIN" >&2; exit 1; }

UI_PORT="${CONTRACT_UI_PORT:-19212}"
API_MEMORY="$(cd "$ROOT" && go tool tenantkit manifest mem-limit api)" ||
  { echo "FAIL manifest: services.api.mem_limit could not be read from platform-tenant.yml" >&2; exit 1; }
UI_MEMORY="$(cd "$ROOT" && go tool tenantkit manifest mem-limit ui)" ||
  { echo "FAIL manifest: services.ui.mem_limit could not be read from platform-tenant.yml" >&2; exit 1; }
[ "$UI_MEMORY" = 192m ] || { echo "FAIL manifest: services.ui.mem_limit is ${UI_MEMORY}, want 192m" >&2; exit 1; }
HARDENED=(--read-only --cap-drop ALL --security-opt no-new-privileges)

random() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }

SUFFIX="$(random 6)"
API="happybabytracker-contract-api-${SUFFIX}"
UI="happybabytracker-contract-ui-${SUFFIX}"
NETWORK="happybabytracker-contract-${SUFFIX}"
VOLUME="happybabytracker-contract-${SUFFIX}"
WORK="$(mktemp -d)"
chmod 0700 "$WORK"
mkdir -m 0755 "${WORK}/tools"

cleanup() {
  docker rm -f "$UI" "$API" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
  docker volume rm "$VOLUME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

UI_URL="http://127.0.0.1:${UI_PORT}"
ORIGIN="http://localhost:${UI_PORT}"
COOKIE_NAME="__Host-happybabytracker_session"
ISSUER="https://sso-${SUFFIX}.invalid"
ADMIN="contract-admin-${SUFFIX}"
PARENT="contract-parent-${SUFFIX}"

# Every secret of the run is in $WORK/secrets, one per line, so the logs can be searched for each.
secret() {
  local value
  value="$(random 24)"
  printf '%s\n' "$value" >>"${WORK}/secrets"
  printf '%s' "$value"
}
remember() { printf '%s\n' "$1" >>"${WORK}/secrets"; }
TOKEN="$(secret)"
ADMIN_PASSWORD="$(secret)"
PARENT_PASSWORD="$(secret)"

# Secrets reach the containers in env files, never on a command line.
old_umask="$(umask)"
umask 077
cat >"${WORK}/api.env" <<EOF
INTERNAL_API_TOKEN=${TOKEN}
AUDIT_KEY=$(secret)
OIDC_ISSUER=${ISSUER}
AUTH_MODE=both
LDAP_URL=ldap://localhost:3890
LDAP_BASE_DN=dc=smoke,dc=invalid
LDAP_BIND_DN=uid=smoke,dc=smoke,dc=invalid
LDAP_BIND_PASSWORD=$(secret)
EOF
cat >"${WORK}/ui.env" <<EOF
INTERNAL_API_TOKEN=${TOKEN}
OIDC_CLIENT_SECRET=$(secret)
SESSION_SEAL_KEY=$(secret)
AUTH_MODE=both
EOF
umask "$old_umask"

# rpc.mjs calls an API method from inside the UI container, as the UI server does: the internal token from the
# container's own environment, the session and the JSON body from stdin. It prints the status, then the body.
cat >"${WORK}/tools/rpc.mjs" <<'JS'
let input = '';
for await (const chunk of process.stdin) input += chunk;
const { procedure, session, body } = JSON.parse(input);
const headers = { 'content-type': 'application/json', authorization: `Bearer ${process.env.INTERNAL_API_TOKEN}` };
if (session) headers['x-session-token'] = session;
const res = await fetch(`${process.env.API_BASE_URL}/${procedure}`, { method: 'POST', headers, body: JSON.stringify(body) });
process.stdout.write(`${res.status}\n${await res.text()}`);
JS
chmod 0644 "${WORK}/tools/rpc.mjs"

pass() { echo "PASS $1"; }

fail() {
  echo "FAIL $1${2:+: $2}" >&2
  docker logs "$API" >&2 || true
  docker logs "$UI" >&2 || true
  exit 1
}

PENDING=()
# pending names a check that needs a later task's page: its failure is reported, the run goes on, and fails at the end.
pending() { # name task -> runs the rest as a command
  local name="$1" task="$2"
  shift 2
  if "$@"; then
    pass "$name"
  else
    echo "FAIL $name (pending ${task})" >&2
    PENDING+=("$name (${task})")
  fi
}

expect_eq() { # name expected actual
  if [ "$2" = "$3" ]; then pass "$1"; else fail "$1" "expected $2, got $3"; fi
}

port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_ok() { # name url
  local _
  for _ in $(seq 1 30); do
    if curl -fsS "$2" >/dev/null 2>&1; then
      pass "$1"
      return 0
    fi
    sleep 1
  done
  fail "$1" "no 200 from $2 within 30 s"
}

# get name path [curl args] -> the status; the headers and body are in $WORK/<name>.{headers,body}.
get() {
  local name="$1" path="$2"
  shift 2
  curl -sS -o "${WORK}/${name}.body" -D "${WORK}/${name}.headers" -w '%{http_code}' -H 'X-Forwarded-For: 203.0.113.9' \
    "$@" "${UI_URL}${path}" || true
}
header_is() { tr -d '\r' <"${WORK}/$1.headers" | grep -ix -- "$2" >/dev/null; }
has_header() { tr -d '\r' <"${WORK}/$1.headers" | grep -i "^$2:" >/dev/null; }

# rpc procedure session body -> "<status>\n<body>"
rpc() {
  printf '{"procedure":"%s","session":"%s","body":%s}' "$1" "$2" "$3" | docker exec -i "$UI" node /contract/rpc.mjs
}
status_of() { head -n 1 <<<"$1"; }
body_of() { tail -n +2 <<<"$1"; }
field() { # json field -> the string value of the first "field":"value"
  sed -n 's/.*"'"$2"'": *"\([^"]*\)".*/\1/p' <<<"$1" | head -n 1
}

# The cgroup's peak in MiB, rounded up (memory.peak, or v1's memory.max_usage_in_bytes); empty when unreadable.
peak_mib() {
  local pid line path file bytes
  pid="$(docker inspect --format '{{.State.Pid}}' "$1" 2>/dev/null)" || return 0
  [ -r "/proc/${pid}/cgroup" ] || return 0
  while IFS= read -r line; do
    case "$line" in
    0::*) path="/sys/fs/cgroup${line#0::}/memory.peak" ;;
    *:memory:*) path="/sys/fs/cgroup/memory${line#*:memory:}/memory.max_usage_in_bytes" ;;
    *) continue ;;
    esac
    [ -r "$path" ] && file="$path" && break
  done <"/proc/${pid}/cgroup"
  [ -n "${file:-}" ] || return 0
  bytes="$(cat "$file")"
  echo $(((bytes + 1048575) / 1048576))
}

mib() { # a docker memory limit (96m, 1g, 100000k, bytes) -> MiB
  local n="${1%[bkmgBKMG]}"
  case "$1" in
  *[gG]) echo $((n * 1024)) ;;
  *[mM]) echo "$n" ;;
  *[kK]) echo $((n / 1024)) ;;
  *) echo $((n / 1048576)) ;;
  esac
}

if port_busy "$UI_PORT"; then
  echo "FAIL port ${UI_PORT} is busy; set CONTRACT_UI_PORT" >&2
  exit 1
fi

for image in "$API_IMAGE" "$UI_IMAGE"; do
  user="$(docker inspect --format '{{.Config.User}}' "$image")"
  [ "$user" = "10001:10001" ] || fail "image user" "an image runs as ${user}"
done
pass "both images run as 10001:10001"

docker network create "$NETWORK" >/dev/null
docker volume create "$VOLUME" >/dev/null

# The UI as the edge runs it, with the API on the smoke network; it starts first.
docker run -d --name "$UI" --network "$NETWORK" "${HARDENED[@]}" --memory "$UI_MEMORY" \
  -p "127.0.0.1:${UI_PORT}:9212" --env-file "${WORK}/ui.env" -v "${WORK}/tools:/contract:ro" \
  -e API_BASE_URL="http://${API}:9210" -e ORIGIN="$ORIGIN" -e OIDC_ISSUER="$ISSUER" -e OIDC_CLIENT_ID=contract \
  "$UI_IMAGE" >/dev/null
wait_ok "ui /healthz" "${UI_URL}/healthz"
code="$(get healthz-api-early /healthz/api --max-time 2)"
[ "$code" != 200 ] || fail "ui /healthz/api waits for the api" "200 before the api ran"
pass "ui /healthz/api waits for the api (${code})"

# The API as the edge runs it: never published, reached by the UI on the smoke network.
docker run -d --name "$API" --network "$NETWORK" "${HARDENED[@]}" --memory "$API_MEMORY" --stop-timeout 30 \
  -v "${VOLUME}:/data" --env-file "${WORK}/api.env" "${TENANT_ENV[@]}" "$API_IMAGE" >/dev/null
expect_eq "the api publishes no port" "" "$(docker port "$API")"
wait_ok "ui /healthz/api" "${UI_URL}/healthz/api"

reminders_healthy() {
  local code
  code="$(get healthz-reminders /healthz/reminders)"
  [ "$code" = 200 ] && ! has_header healthz-reminders set-cookie
}
if reminders_healthy; then pass "ui /healthz/reminders is 200 without a session"; else fail "ui /healthz/reminders is 200 without a session"; fi

# The service worker and the web manifest: public static files, no cookie, the recorded goldens byte for byte (the
# worker's build version normalised as api/tools/record-goldens/golden.NormaliseServiceWorker does).
normalise_worker() {
  perl -0777 -e '$_ = <STDIN>; my $n = () = /globalThis\.__sveltekit_[0-9a-z]+=\{.*?version:`[0-9]+`\}/g;
    die "build-version globals: $n\n" unless $n == 1;
    s/globalThis\.__sveltekit_[0-9a-z]+=\{(.*?)version:`[0-9]+`\}/globalThis.__sveltekit_{{version_hash}}={$1version:`{{version}}`}/;
    print' <"$1"
}
manifest_is_golden() {
  local code
  code="$(get manifest /manifest.webmanifest)"
  [ "$code" = 200 ] && header_is manifest 'content-type: application/manifest+json' &&
    ! has_header manifest set-cookie && cmp -s "${WORK}/manifest.body" "${GOLDENS}/manifest.webmanifest"
}
worker_is_golden() {
  local code
  code="$(get worker /service-worker.js)"
  [ "$code" = 200 ] && tr -d '\r' <"${WORK}/worker.headers" | grep -iE '^content-type: (text|application)/javascript' >/dev/null &&
    ! has_header worker set-cookie && normalise_worker "${WORK}/worker.body" >"${WORK}/worker.normal" 2>/dev/null &&
    cmp -s "${WORK}/worker.normal" "${GOLDENS}/service-worker.js"
}
pending "/manifest.webmanifest is the golden, public, with its type" B9 manifest_is_golden
pending "/service-worker.js is the golden, public, with its type" B9 worker_is_golden

# The admin CLI, as the runbook runs it: same volume and uid, no network.
admin() {
  local out
  out="$(docker run -i --rm --network none "${HARDENED[@]}" --memory "$API_MEMORY" -v "${VOLUME}:/data" \
    -e AUTH_MODE=both "${TENANT_ENV[@]}" "$API_IMAGE" admin "$@" 2>&1)" && return 0
  printf '%s\n' "$out" | grep -v '^{' >&2 || true
  return 1
}
printf '%s\n' "$ADMIN_PASSWORD" | admin create "$ADMIN" --role admin || fail "cli create admin" "refused"
pass "cli create admin exits 0"

sign_in() { # username password -> the session token
  local out
  out="$(rpc tenantkit.identity.v1.SessionService/SignIn "" \
    "{\"username\":\"$1\",\"password\":\"$2\",\"clientAddress\":\"203.0.113.9\"}")"
  [ "$(status_of "$out")" = 200 ] || return 1
  field "$(body_of "$out")" sessionToken
}
ADMIN_SESSION="$(sign_in "$ADMIN" "$ADMIN_PASSWORD")" || fail "admin signs in" "refused"
remember "$ADMIN_SESSION"
pass "the admin signs in"

# An invite link: CreateParent answers PUBLIC_ORIGIN/invite/<43 base64url characters>, valid 72 hours.
invite() { # username -> the invite link
  local out
  out="$(rpc happybabytracker.v1.HappybabytrackerService/CreateParent "$ADMIN_SESSION" \
    "{\"username\":\"$1\",\"displayName\":\"Contract parent\"}")"
  [ "$(status_of "$out")" = 200 ] || return 1
  field "$(body_of "$out")" inviteUrl
}
LINK="$(invite "$PARENT")" || fail "the admin invites a parent" "CreateParent refused"
INVITE_TOKEN="${LINK##*/}"
remember "$INVITE_TOKEN"
case "$LINK" in
"${PUBLIC_ORIGIN}/invite/"*) ;;
*) fail "the invite link" "not under ${PUBLIC_ORIGIN}/invite/" ;;
esac
[[ "$INVITE_TOKEN" =~ ^[A-Za-z0-9_-]{43}$ ]] || fail "the invite link" "the token is not 43 base64url characters"
pass "an invite link is ${PUBLIC_ORIGIN}/invite/<43 base64url characters>"

# The UI's invite page: public, no-store, same-origin referrer; it names no one but the invited username.
invite_page() {
  local code
  code="$(get invite-page "/invite/${INVITE_TOKEN}")"
  [ "$code" = 200 ] && header_is invite-page 'cache-control: no-store' &&
    header_is invite-page 'referrer-policy: same-origin' && grep -qF -- "$PARENT" "${WORK}/invite-page.body"
}
if invite_page; then pass "the invite page renders for its link, no-store and same-origin"; else fail "the invite page renders for its link, no-store and same-origin"; fi

# The invitee redeems it (RedeemLink, as the invite page's form does) and creates a kid.
out="$(rpc happybabytracker.v1.HappybabytrackerService/RedeemLink "" \
  "{\"token\":\"${INVITE_TOKEN}\",\"password\":\"${PARENT_PASSWORD}\",\"clientAddress\":\"203.0.113.9\"}")"
[ "$(status_of "$out")" = 200 ] || fail "the invite is redeemed" "status $(status_of "$out")"
PARENT_SESSION="$(field "$(body_of "$out")" sessionToken)"
remember "$PARENT_SESSION"
pass "the invite is redeemed with a password and starts a session"
out="$(rpc happybabytracker.v1.HappybabytrackerService/RedeemLink "" \
  "{\"token\":\"${INVITE_TOKEN}\",\"password\":\"${PARENT_PASSWORD}\",\"clientAddress\":\"203.0.113.9\"}")"
expect_eq "a spent invite is not found" 404 "$(status_of "$out")"
out="$(rpc happybabytracker.v1.HappybabytrackerService/CreateKid "$PARENT_SESSION" \
  '{"name":"Contract Kid","birthDate":"2026-03-04","sex":"female","timeZone":"UTC","growthSource":"who"}')"
[ "$(status_of "$out")" = 200 ] || fail "the parent creates a kid" "status $(status_of "$out")"
KID="$(sed -n 's/.*"kid": *{[^}]*"id": *"\([^"]*\)".*/\1/p' <<<"$(body_of "$out")" | head -n 1)"
[ -n "$KID" ] || KID="$(field "$(body_of "$out")" id)"
[ -n "$KID" ] || fail "the parent creates a kid" "no kid id in the answer"
pass "the parent creates a kid"

# The PDF export: the API's file names its two dates and is a PDF; the UI serves it as today's attachment.
FROM=2026-03-04
TO=2026-03-31
out="$(rpc happybabytracker.v1.HappybabytrackerService/ExportPdf "$PARENT_SESSION" \
  "{\"kidId\":\"${KID}\",\"from\":\"${FROM}\",\"to\":\"${TO}\",\"modules\":[\"bottles\",\"growth\"]}")"
[ "$(status_of "$out")" = 200 ] || fail "ExportPdf" "status $(status_of "$out")"
file="$(body_of "$out")"
{ [ "$(field "$file" contentType)" = application/pdf ] &&
  [ "$(field "$file" filename)" = "happybabytracker-${FROM}-${TO}.pdf" ] &&
  [ "$(field "$file" content | base64 -d 2>/dev/null | head -c 7)" = '%PDF-1.' ]; } ||
  fail "ExportPdf" "not a PDF named happybabytracker-${FROM}-${TO}.pdf"
pass "ExportPdf answers a PDF named happybabytracker-${FROM}-${TO}.pdf"

login() { # name username password -> the session cookie, or nothing
  printf '%s' "$3" | curl -sS -o /dev/null -D "${WORK}/$1.headers" -X POST "${UI_URL}/login" \
    -H 'X-Forwarded-For: 203.0.113.9' -H "Origin: ${ORIGIN}" --data-urlencode "username=$2" \
    --data-urlencode 'password@-' >/dev/null 2>&1 || true
  { grep -i "^set-cookie: ${COOKIE_NAME}=" "${WORK}/$1.headers" | sed -E 's/^[^=]*=([^;]*).*/\1/' | tr -d '\r'; } || true
}
COOKIE="$(login parent-login "$PARENT" "$PARENT_PASSWORD")"
[ -n "$COOKIE" ] || fail "the parent signs in through the UI" "no ${COOKIE_NAME} cookie"
remember "$COOKIE"
pass "the parent signs in through the UI"

pdf_download() {
  local code
  code="$(get export "/kids/${KID}/export/pdf" -X POST -H "Origin: ${ORIGIN}" -H "Cookie: ${COOKIE_NAME}=${COOKIE}" \
    -H 'Content-Type: application/x-www-form-urlencoded' --data-urlencode "from=${FROM}" --data-urlencode "to=${TO}" \
    --data-urlencode modules=bottles --data-urlencode modules=growth --max-time 30)"
  [ "$code" = 200 ] && header_is export 'content-type: application/pdf' &&
    header_is export "content-disposition: attachment; filename=\"happybabytracker-${FROM}-${TO}.pdf\"" &&
    header_is export 'cache-control: no-store' && [ "$(head -c 7 "${WORK}/export.body")" = '%PDF-1.' ] &&
    tail -c 8 "${WORK}/export.body" | grep -aF '%%EOF' >/dev/null
}
if pdf_download; then pass "the UI's PDF export is an attachment named by its two dates, no-store"; else fail "the UI's PDF export is an attachment named by its two dates, no-store"; fi

# A restart keeps the data and the sessions.
api_peak_before="$(peak_mib "$API")"
ui_peak_before="$(peak_mib "$UI")"
docker restart -t 30 "$API" >/dev/null
wait_ok "ui /healthz/api after an api restart" "${UI_URL}/healthz/api"
out="$(rpc happybabytracker.v1.HappybabytrackerService/ListKids "$PARENT_SESSION" '{}')"
{ [ "$(status_of "$out")" = 200 ] && grep -qF -- "$KID" <<<"$(body_of "$out")"; } ||
  fail "the kid and the session survive an api restart" "status $(status_of "$out")"
pass "the kid and the session survive an api restart"

for c in "$API" "$UI"; do
  expect_eq "read-only root ${c%-*}" true "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$c" || true)"
done
expect_eq "ui uid" 10001 "$(docker exec "$UI" node -e 'process.stdout.write(String(process.getuid()))' || true)"

memory() { # name container limit before
  local after peak limit
  after="$(peak_mib "$2")"
  if [ -z "$4" ] || [ -z "$after" ]; then
    fail "$1 memory" "the cgroup's memory peak could not be read"
  fi
  peak=$(($4 > after ? $4 : after))
  limit="$(mib "$3")"
  [ "$(docker inspect --format '{{.State.OOMKilled}}' "$2")" = false ] || fail "$1 memory" "OOM-killed"
  if [ "$peak" -lt "$limit" ]; then pass "$1 memory peak ${peak} MiB within ${3}"; else fail "$1 memory" "peak ${peak} MiB, limit ${3}"; fi
}
memory api "$API" "$API_MEMORY" "$api_peak_before"
memory ui "$UI" "$UI_MEMORY" "$ui_peak_before"

logs="$(docker logs "$API" 2>&1; docker logs "$UI" 2>&1)"
if grep -qF -f "${WORK}/secrets" <<<"$logs"; then fail "logs hold no secret" "a token, password or session is logged"; fi
if grep -qF -e "$PARENT" -e "$ADMIN" <<<"$logs"; then fail "logs hold no username" "a username is logged"; fi
pass "logs hold no secret and no username"

if [ "${#PENDING[@]}" -gt 0 ]; then
  echo "FAIL ${#PENDING[@]} pending checks:" >&2
  printf '  %s\n' "${PENDING[@]}" >&2
  exit 1
fi
echo "contract smoke: ok"
