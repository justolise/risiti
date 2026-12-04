#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-}"
WEB_URL="${WEB_URL:-}"
DEMO_EMAIL="${DEMO_EMAIL:-owner@demo.risiti.local}"
DEMO_PASSWORD="${DEMO_PASSWORD:-Demo#12345}"

if [[ -z "$API_URL" || -z "$WEB_URL" ]]; then
  echo "Usage: API_URL=http://localhost:3000/api/v1 WEB_URL=http://localhost:5173 $0"
  exit 2
fi

API_URL="${API_URL%/}"
WEB_URL="${WEB_URL%/}"

FAILURES=0

pass() {
  printf "PASS  %s\n" "$1"
}

fail() {
  printf "FAIL  %s (%s)\n" "$1" "$2"
  FAILURES=$((FAILURES + 1))
}

# 1. API health check (HTTP 200 + db up)
HEALTH_TMP=$(mktemp)
HEALTH_CODE=$(curl -sS -o "$HEALTH_TMP" -w "%{http_code}" "$API_URL/health" || echo "000")
HEALTH_BODY=$(cat "$HEALTH_TMP")
rm -f "$HEALTH_TMP"
if [[ "$HEALTH_CODE" == "200" && "$HEALTH_BODY" == *'"db":"up"'* ]]; then
  pass "GET $API_URL/health returns 200 with db up"
else
  fail "GET $API_URL/health" "status=$HEALTH_CODE body=$HEALTH_BODY"
fi

# 2. Demo owner login returns accessToken
LOGIN_TMP=$(mktemp)
LOGIN_CODE=$(curl -sS -o "$LOGIN_TMP" -w "%{http_code}" \
  -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$DEMO_EMAIL\",\"password\":\"$DEMO_PASSWORD\"}" || echo "000")
TOKEN=$(node -e "try{const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(d.accessToken||'')}catch{}" "$LOGIN_TMP")
rm -f "$LOGIN_TMP"
if [[ ("$LOGIN_CODE" == "200" || "$LOGIN_CODE" == "201") && -n "$TOKEN" ]]; then
  pass "POST $API_URL/auth/login returned JWT token"
else
  fail "POST $API_URL/auth/login" "status=$LOGIN_CODE"
fi

# 3. GET /auth/me with token returns 200
ME_CODE=$(curl -sS -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" "$API_URL/auth/me" || echo "000")
if [[ "$ME_CODE" == "200" ]]; then
  pass "GET $API_URL/auth/me returns 200"
else
  fail "GET $API_URL/auth/me" "status=$ME_CODE"
fi

# 4. GET /suppliers with token returns 200
SUP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" "$API_URL/suppliers" || echo "000")
if [[ "$SUP_CODE" == "200" ]]; then
  pass "GET $API_URL/suppliers returns 200"
else
  fail "GET $API_URL/suppliers" "status=$SUP_CODE"
fi

# 5. Web root returns 200 and SPA rewrite /portal/test returns 200
WEB_ROOT_CODE=$(curl -sS -o /dev/null -w "%{http_code}" "$WEB_URL/" || echo "000")
if [[ "$WEB_ROOT_CODE" == "200" ]]; then
  pass "GET $WEB_URL/ returns 200"
else
  fail "GET $WEB_URL/" "status=$WEB_ROOT_CODE"
fi

WEB_PORTAL_CODE=$(curl -sS -o /dev/null -w "%{http_code}" "$WEB_URL/portal/test" || echo "000")
if [[ "$WEB_PORTAL_CODE" == "200" ]]; then
  pass "GET $WEB_URL/portal/test returns 200 (SPA rewrite works)"
else
  fail "GET $WEB_URL/portal/test" "status=$WEB_PORTAL_CODE"
fi

# 6. CORS preflight from allowed WEB_URL origin returns matching header
CORS_ALLOW_HEADERS=$(curl -sS -D - -o /dev/null -X OPTIONS "$API_URL/health" \
  -H "Origin: $WEB_URL" \
  -H "Access-Control-Request-Method: GET" | tr -d '\r')
if echo "$CORS_ALLOW_HEADERS" | grep -qi "^Access-Control-Allow-Origin: $WEB_URL$"; then
  pass "CORS preflight allows WEB_URL origin ($WEB_URL)"
else
  fail "CORS preflight for $WEB_URL" "missing Access-Control-Allow-Origin"
fi

# 7. CORS preflight from untrusted origin must NOT return Access-Control-Allow-Origin
EVIL_ORIGIN="https://untrusted.example.invalid"
CORS_DENY_HEADERS=$(curl -sS -D - -o /dev/null -X OPTIONS "$API_URL/health" \
  -H "Origin: $EVIL_ORIGIN" \
  -H "Access-Control-Request-Method: GET" | tr -d '\r')
if echo "$CORS_DENY_HEADERS" | grep -qi "^Access-Control-Allow-Origin:"; then
  fail "CORS rejected untrusted origin" "unexpected Access-Control-Allow-Origin header present"
else
  pass "CORS does not allow untrusted origin ($EVIL_ORIGIN)"
fi

if [[ "$FAILURES" -gt 0 ]]; then
  echo "Smoke test finished with $FAILURES failure(s)."
  exit 1
fi

echo "All smoke checks passed."
