#!/usr/bin/env bash
# What scripts/smoke.sh calls of happybabytracker's own contract. Yours: written once, never rewritten by tenantkit upgrade.
# The defaults call the generated sample; when your proto replaces it, name your own method, scope and tool here.
# shellcheck disable=SC2034 # scripts/smoke.sh reads these

# A method the smoke's signed-in person may call (package.v1.Service/Method), and its JSON request. That person holds
# the role in api/acl/roles.yaml that manages users, or else the first that `happybabytracker-api admin roles` lists.
SMOKE_GUARDED_METHOD=happybabytracker.v1.HappybabytrackerService/ListParents
SMOKE_GUARDED_BODY='{}'

# With the mcp part: a scope from api/acl/roles.yaml for the person's access token, and a tool the token may call
# that succeeds with these arguments (a JSON object on one line).
# happybabytracker has no mcp part and no scope.
SMOKE_MCP_SCOPE=
SMOKE_MCP_TOOL=
SMOKE_MCP_TOOL_ARGS=

# Settings of your own that serve needs to start, as NAME=value, passed with -e to every docker run of the API image;
# none by default. For example: SMOKE_ENV=(REGION=eu "GREETING=hello there")
# serve's service settings (config.Load) need PUBLIC_ORIGIN, the origin invite and reset links name.
# Web Push and ntfy are on, as the edge runs them, so the UI's end-to-end tests (scripts/ui-e2e.sh reads SMOKE_ENV)
# reach the notifications page's devices and topic: a throwaway VAPID key made here for each run (the raw P-256
# scalar of a fresh key, unpadded base64url), endpoints checked for syntax only (HBT_ALLOW_FAKE_PUSH), and an ntfy
# server that is never reached (the tests store topics and send nothing).
# The provider search is on, against the stub registry ui/e2e/stub-npi.ts starts on this port for the provider-search
# spec (B9d); the API accepts only a loopback NPI_REGISTRY_URL, and where nothing listens there a search is
# unavailable, never NPPES.
smoke_vapid_key() {
  openssl ecparam -name prime256v1 -genkey -noout -outform DER | tail -c +8 | head -c 32 | openssl base64 -A |
    tr '+/' '-_' | tr -d '='
}
SMOKE_ENV=(PUBLIC_ORIGIN=https://smoke.invalid "VAPID_PRIVATE_KEY=$(smoke_vapid_key)" VAPID_SUBJECT=https://smoke.invalid
  HBT_ALLOW_FAKE_PUSH=1 NTFY_URL=http://127.0.0.1:9 NTFY_TOPIC_PREFIX=hbt NPI_SEARCH=1
  NPI_REGISTRY_URL=http://127.0.0.1:13050/api/)

# Services of your own beyond one per service class, as name:class: each gets a throwaway SERVICE_KEYS entry next to
# the one per class, in the smoke and in scripts/ui-e2e.sh, when your serve needs a service by name. For example:
# SMOKE_SERVICES=(ops:app)
SMOKE_SERVICES=()
