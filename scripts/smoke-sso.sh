#!/usr/bin/env bash
# Runs both images against a stub OIDC issuer (scripts/smoke-issuer.mjs, in the UI image's node) and walks the SSO flows
# a browser takes, with curl: invite by SSO, SSO login, Link SSO for a parent and the admin, and the refusals.
set -euo pipefail

API_IMAGE="${1:?usage: smoke-sso.sh <api-image> <ui-image>}"
UI_IMAGE="${2:?usage: smoke-sso.sh <api-image> <ui-image>}"

UI_PORT="${SMOKE_UI_PORT:-9212}"
ISS_PORT="${SMOKE_ISSUER_PORT:-9443}"
REPO="$(cd "$(dirname "$0")/.." && pwd)"

rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }

SUFFIX="$(rand 6)"
API="hbt-sso-api-${SUFFIX}"
UI="hbt-sso-ui-${SUFFIX}"
ISS="hbt-sso-issuer-${SUFFIX}"
NETWORK="hbt-sso-${SUFFIX}"
VOLUME="hbt-sso-${SUFFIX}"
WORK="$(mktemp -d)"

INTERNAL_API_TOKEN="$(rand 24)"
SEAL_KEY="$(rand 24)"
CLIENT_SECRET="$(rand 24)"
ADMIN_USERNAME="adm-${SUFFIX}"
ADMIN_PASSWORD="$(rand 24)"
PASSWORD_B="$(rand 24)"
USER_A="sso-a"
USER_B="sso-b"
SUB_A="sub-a-${SUFFIX}"
SUB_B="sub-b-${SUFFIX}"
SUB_ADMIN="sub-admin-${SUFFIX}"
SUB_X="sub-x-${SUFFIX}"

UI_URL="http://127.0.0.1:${UI_PORT}"
ORIGIN="https://localhost:${UI_PORT}"
FORWARDED_HOST="localhost:${UI_PORT}"
ISSUER="https://${ISS}:${ISS_PORT}"
ADDR=203.0.113.20

cleanup() {
  docker rm -f "$UI" "$API" "$ISS" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
  docker volume rm "$VOLUME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

pass() { echo "PASS: $1"; }

fail() {
  echo "FAIL: $1${2:+: $2}" >&2
  docker logs "$ISS" 2>&1 | tail -n 20 >&2 || true
  docker logs "$API" 2>&1 | tail -n 40 >&2 || true
  docker logs "$UI" 2>&1 | tail -n 40 >&2 || true
  exit 1
}

wait_ok() { # url [curl-args]
  local _ url="$1"
  shift
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 10 "$@" "$url" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

# Sent as the proxy sends it; cookies are a full Cookie header value or '-'.
req() { # name cookies curl-args... -> status; body and headers in $WORK/<name>.*
  local name="$1" cookies="$2"
  shift 2
  local args=(-sS --max-time 15 -o "$WORK/$name.body" -D "$WORK/$name.headers" -w '%{http_code}'
    -H 'X-Forwarded-Proto: https' -H "X-Forwarded-Host: ${FORWARDED_HOST}"
    -H "X-Forwarded-For: ${ADDR}" -H 'Accept: text/html')
  if [ "$cookies" != "-" ]; then args+=(-H "Cookie: ${cookies}"); fi
  curl "${args[@]}" "$@" || echo 000
}

form() { # name cookies path field=value...
  local name="$1" cookies="$2" path="$3"
  shift 3
  local data=(--data '') kv
  if [ "$#" -gt 0 ]; then data=(); fi
  for kv in "$@"; do data+=(--data-urlencode "$kv"); done
  req "$name" "$cookies" -X POST "$UI_URL$path" -H "Origin: ${ORIGIN}" \
    -H 'Content-Type: application/x-www-form-urlencoded' "${data[@]}"
}

location() { grep -i '^location:' "$WORK/$1.headers" | sed -E 's/^[^:]*: *//' | tr -d '\r' || true; }

cookie_of() { # name cookie-name -> the value the response sets ('' when none or cleared)
  { grep -i "^set-cookie: $2=" "$WORK/$1.headers" | sed -E 's/^[^=]*=([^;]*).*/\1/' | tr -d '\r' | tail -n 1; } || true
}

body_has() { grep -qF -- "$2" "$WORK/$1.body"; }

login() { # name username password -> session cookie
  local code session
  code="$(form "$1" - /login "username=$2" "password=$3")"
  session="$(cookie_of "$1" __Secure-hbt_session)"
  { [ "$code" = 303 ] && [ -n "$session" ]; } || fail "login $1" "status $code"
  echo "$session"
}

invite_path() { # body-name -> the invite link's path
  local url
  url="$(tr -d '\n' <"$WORK/$1.body" | grep -oE '<input[^>]*data-testid="parent-link"[^>]*>' | head -n 1 |
    grep -oE ' value="[^"]*"' | sed -E 's/^ value="//; s/"$//' | head -n 1 || true)"
  [ -n "$url" ] || fail "invite link $1" "none shown"
  echo "${url#"$ORIGIN"}"
}

# The start's 303 goes to the issuer; the browser follows it, the issuer redirects to the callback.
idp() { # name start-name sub|deny -> the callback path with its query
  local to code extra
  to="$(location "$2")"
  case "$to" in "$ISSUER/authorize?"*) ;; *) fail "$1 start" "Location is not the issuer's authorization endpoint" ;; esac
  if [ "$3" = deny ]; then extra='smoke_deny=1'; else extra="smoke_sub=$3"; fi
  code="$(curl -sS --max-time 15 -o /dev/null -D "$WORK/$1.idp.headers" -w '%{http_code}' \
    --cacert "$PUB/issuer.crt" --resolve "${ISS}:${ISS_PORT}:127.0.0.1" "$to&$extra" || echo 000)"
  [ "$code" = 302 ] || fail "$1 issuer" "status $code"
  to="$(grep -i '^location:' "$WORK/$1.idp.headers" | sed -E 's/^[^:]*: *//' | tr -d '\r')"
  case "$to" in "$ORIGIN/auth/callback?"*) echo "${to#"$ORIGIN"}" ;; *) fail "$1 issuer" "redirect is not the callback" ;; esac
}

# The full browser round trip: start (a form POST), issuer, callback; leaves the callback page in $WORK/<name>.*
sso() { # name session|- start-path sub|deny [field=value...] -> callback status
  local name="$1" session="$2" path="$3" sub="$4" code oidc cookies
  shift 4
  cookies='-'
  if [ "$session" != - ]; then cookies="__Secure-hbt_session=${session}"; fi
  code="$(form "$name.start" "$cookies" "$path" "$@")"
  [ "$code" = 303 ] || fail "$name start" "status $code"
  oidc="$(cookie_of "$name.start" __Secure-hbt_oidc)"
  [ -n "$oidc" ] || fail "$name start" "no transaction cookie"
  path="$(idp "$name" "$name.start" "$sub")"
  req "$name" "__Secure-hbt_oidc=${oidc}" "$UI_URL$path"
}

confirm() { # name callback-name session|- -> status of POST /auth/confirm
  local oidc cookies
  oidc="$(cookie_of "$2" __Secure-hbt_oidc)"
  [ -n "$oidc" ] || fail "$1" "no pending cookie from the callback"
  cookies="__Secure-hbt_oidc=${oidc}"
  if [ "$3" != - ]; then cookies="$cookies; __Secure-hbt_session=$3"; fi
  form "$1" "$cookies" /auth/confirm choice=confirm
}

refused_with() { # code -> succeeds when the UI logged that refusal code
  docker logs "$UI" 2>&1 | grep -F '"sso refused"' | grep -qF "\"code\":\"$1\""
}

for p in "$UI_PORT" "$ISS_PORT"; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then
    echo "FAIL: port $p is busy; set SMOKE_UI_PORT or SMOKE_ISSUER_PORT" >&2
    exit 1
  fi
done

# Readable by the containers' uid 10001; the key is a throwaway for this run.
PUB="$WORK/pub"
mkdir -m 0755 "$PUB"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=${ISS}" -addext "subjectAltName=DNS:${ISS}" \
  -keyout "$PUB/issuer.key" -out "$PUB/issuer.crt" >/dev/null 2>&1
cp "$REPO/scripts/smoke-issuer.mjs" "$PUB/issuer.mjs"
chmod 0644 "$PUB"/*

docker network create "$NETWORK" >/dev/null
docker volume create "$VOLUME" >/dev/null
docker run -d --name "$ISS" --network "$NETWORK" --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p "127.0.0.1:${ISS_PORT}:${ISS_PORT}" -v "$PUB":/smoke:ro \
  -e ISSUER="$ISSUER" -e CLIENT_ID=happybabytracker -e CLIENT_SECRET="$CLIENT_SECRET" \
  -e REDIRECT_URI="$ORIGIN/auth/callback" -e TLS_KEY=/smoke/issuer.key -e TLS_CERT=/smoke/issuer.crt \
  --entrypoint node "$UI_IMAGE" /smoke/issuer.mjs >/dev/null

# The edge's shape: no env admin; the CLI creates it on the empty database before the API starts.
printf '%s\n' "$ADMIN_PASSWORD" | docker run --rm -i --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges -v "$VOLUME":/data "$API_IMAGE" admin create "$ADMIN_USERNAME" \
  >"$WORK/cli.log" 2>&1 || fail "0 CLI admin create" "exit $?"
docker run -d --name "$API" --network "$NETWORK" --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$VOLUME":/data -e AUTH_MODE=both -e INTERNAL_API_TOKEN="$INTERNAL_API_TOKEN" -e PUBLIC_ORIGIN="$ORIGIN" \
  "$API_IMAGE" >/dev/null
docker run -d --name "$UI" --network "$NETWORK" --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p "127.0.0.1:${UI_PORT}:9212" -v "$PUB":/smoke:ro -e NODE_EXTRA_CA_CERTS=/smoke/issuer.crt \
  -e API_BASE_URL="http://${API}:9210" -e ORIGIN="$ORIGIN" -e INTERNAL_API_TOKEN="$INTERNAL_API_TOKEN" \
  -e OIDC_ISSUER="$ISSUER" -e OIDC_CLIENT_ID=happybabytracker -e OIDC_CLIENT_SECRET="$CLIENT_SECRET" \
  -e SESSION_SEAL_KEY="$SEAL_KEY" "$UI_IMAGE" >/dev/null

wait_ok "$UI_URL/healthz/api" || fail "0 ui /healthz/api" "no 200 within 30 s"
wait_ok "https://${ISS}:${ISS_PORT}/.well-known/openid-configuration" \
  --cacert "$PUB/issuer.crt" --resolve "${ISS}:${ISS_PORT}:127.0.0.1" || fail "0 issuer discovery" "no 200 within 30 s"
pass "0 the API starts on a CLI-created admin with no env admin; UI and stub issuer up"

# 1. Invite redeemed by SSO: a re-authentication is demanded, the confirmation names both sides, the parent lands home.
ADMIN_SESSION="$(login admin-login "$ADMIN_USERNAME" "$ADMIN_PASSWORD")"
code="$(form create-a "__Secure-hbt_session=${ADMIN_SESSION}" '/admin/parents?/create' "username=$USER_A" 'display_name=SSO A')"
[ "$code" = 200 ] || fail "1 create $USER_A" "status $code"
INVITE_A="$(invite_path create-a)"
code="$(sso invite-a - "$INVITE_A?/sso" "$SUB_A")"
case "$(location invite-a.start)" in *prompt=login*max_age=1*|*max_age=1*prompt=login*) ;; *) fail "1 invite start" "no prompt=login with max_age=1" ;; esac
{ [ "$code" = 200 ] && body_has invite-a "You are linking smoke-${SUB_A} to ${USER_A}"; } || fail "1 invite callback" "status $code"
code="$(confirm invite-a-confirm invite-a -)"
SESSION_A="$(cookie_of invite-a-confirm __Secure-hbt_session)"
{ [ "$code" = 303 ] && [ "$(location invite-a-confirm)" = / ] && [ -n "$SESSION_A" ]; } || fail "1 invite confirm" "status $code"
code="$(req home-a "__Secure-hbt_session=${SESSION_A}" "$UI_URL/")"
[ "$code" = 200 ] || fail "1 home after redemption" "status $code"
code="$(req invite-a-again - "$UI_URL$INVITE_A")"
body_has invite-a-again 'no longer valid' || fail "1 used invite" "status $code, still offered"
pass "1 an invite is redeemed by SSO (prompt=login, max_age=1), lands home and cannot be used again"

# 2. SSO login: no forced re-authentication; the session cookie arrives on the 200 callback page.
code="$(sso login-a - /auth/sso "$SUB_A")"
case "$(location login-a.start)" in *prompt=login*) fail "2 login start" "a plain login forces re-authentication" ;; esac
{ [ "$code" = 200 ] && [ -n "$(cookie_of login-a __Secure-hbt_session)" ]; } || fail "2 SSO login" "status $code, no session"
pass "2 SSO login of a linked parent answers 200 with a session"

# 3. Refusals: an unlinked subject and an IdP denial get "did not complete", no session, and their codes in the log.
code="$(sso login-x - /auth/sso "$SUB_X")"
{ [ "$code" = 200 ] && body_has login-x 'did not complete' && [ -z "$(cookie_of login-x __Secure-hbt_session)" ]; } ||
  fail "3 unlinked" "status $code"
refused_with not_linked || fail "3 unlinked" "no not_linked in the UI log"
code="$(sso login-deny - /auth/sso deny)"
{ [ "$code" = 200 ] && body_has login-deny 'did not complete'; } || fail "3 denied" "status $code"
refused_with idp_error || fail "3 denied" "no idp_error in the UI log"
pass "3 an unlinked subject (not_linked) and an IdP denial (idp_error) are refused without a session"

# 4. Link SSO for a password parent: re-auth, forced re-authentication, confirmation bound to the session.
code="$(form create-b "__Secure-hbt_session=${ADMIN_SESSION}" '/admin/parents?/create' "username=$USER_B" 'display_name=SSO B')"
[ "$code" = 200 ] || fail "4 create $USER_B" "status $code"
INVITE_B="$(invite_path create-b)"
code="$(form redeem-b - "$INVITE_B?/password" "password=$PASSWORD_B" "confirm=$PASSWORD_B")"
SESSION_B="$(cookie_of redeem-b __Secure-hbt_session)"
{ [ "$code" = 303 ] && [ -n "$SESSION_B" ]; } || fail "4 password redemption" "status $code"
code="$(sso link-b "$SESSION_B" /account/link-sso "$SUB_B" "password=$PASSWORD_B")"
case "$(location link-b.start)" in *max_age=1*) ;; *) fail "4 link start" "no max_age=1" ;; esac
{ [ "$code" = 200 ] && body_has link-b "You are linking smoke-${SUB_B} to ${USER_B}"; } || fail "4 link callback" "status $code"
code="$(confirm link-b-confirm link-b "$SESSION_B")"
{ [ "$code" = 303 ] && [ "$(location link-b-confirm)" = /account ]; } || fail "4 link confirm" "status $code"
code="$(sso login-b - /auth/sso "$SUB_B")"
{ [ "$code" = 200 ] && [ -n "$(cookie_of login-b __Secure-hbt_session)" ]; } || fail "4 SSO login after link" "status $code"
pass "4 a password parent links SSO through re-auth and confirmation, then signs in by SSO"

# 5. The admin: linking a parent's subject is refused (already_linked); its own subject links and lands on the admin home.
code="$(sso admin-cross "$ADMIN_SESSION" /admin/account/link-sso "$SUB_A" "password=$ADMIN_PASSWORD")"
[ "$code" = 200 ] || fail "5 admin cross-link callback" "status $code"
code="$(confirm admin-cross-confirm admin-cross "$ADMIN_SESSION")"
{ [ "$code" = 200 ] && body_has admin-cross-confirm 'already linked'; } || fail "5 cross-link" "status $code, not refused"
refused_with already_linked || fail "5 cross-link" "no already_linked in the UI log"
code="$(sso admin-link "$ADMIN_SESSION" /admin/account/link-sso "$SUB_ADMIN" "password=$ADMIN_PASSWORD")"
{ [ "$code" = 200 ] && body_has admin-link "You are linking smoke-${SUB_ADMIN} to ${ADMIN_USERNAME}"; } ||
  fail "5 admin link callback" "status $code"
code="$(confirm admin-link-confirm admin-link "$ADMIN_SESSION")"
{ [ "$code" = 303 ] && [ "$(location admin-link-confirm)" = /admin/account ]; } || fail "5 admin link confirm" "status $code"
code="$(sso login-admin - /auth/sso "$SUB_ADMIN")"
{ [ "$code" = 200 ] && [ -n "$(cookie_of login-admin __Secure-hbt_session)" ] && body_has login-admin '/admin/parents'; } ||
  fail "5 admin SSO login" "status $code"
pass "5 a parent's subject cannot link to the admin; the admin's own links and signs in to the admin home"

# 6. No subject or IdP label in either container's log.
for c in "$API" "$UI"; do
  for s in "$SUB_A" "$SUB_B" "$SUB_ADMIN" "$SUB_X" smoke-sub- "$CLIENT_SECRET"; do
    if docker logs "$c" 2>&1 | grep -qF -- "$s"; then fail "6 logs" "$c logged a subject, label or secret"; fi
  done
done
pass "6 no subject, IdP label or client secret in the API or UI logs"
