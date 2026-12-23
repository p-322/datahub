#!/usr/bin/env bash
#
# A FILE THAT DOES NOT EXIST IS "NOT FOUND", AND NOTHING MORE — asked of a
# running datahub.
#
# Browsers, search engines and bots ask for files a site does not have
# (/favicon.ico, /wp-login.php). The datahub used to start a page for each of
# them and write a line about a missing language in the log. Which address
# goes where is decided by Next.js itself, so only a running server can tell.
#
# Checks:
#   1. a missing file is answered with 404 and the words "Not found"
#      and nobody may keep that answer: the next release may bring the file
#   2. asking for it writes nothing in the log
#   3. a file that exists is still served
#   4. an address with a dot inside a name, as the datahub writes it (%252E),
#      still goes to its page. No backend is needed: any answer but the one
#      for a missing file is a pass.
#
# Usage:  bash scripts/verify-missing-files.sh <address> <command that prints the server's log>
#         bash scripts/verify-missing-files.sh http://127.0.0.1:3000 docker logs datahub
set -uo pipefail

BASE="${1:?usage: $0 <address> <command that prints the log>}"
shift
[[ $# -gt 0 ]] || { echo "Which command prints the server's log?" >&2; exit 2; }

body="$(mktemp)"
headers="$(mktemp)"
trap 'rm -f "${body}" "${headers}"' EXIT
failed=0

ask() { curl -s --noproxy '*' --max-time 20 -D "${headers}" -o "${body}" -w '%{http_code}' "${BASE}$1" || true; }
log_lines() { "$@" 2>&1 | wc -l | tr -d ' '; }
bad() { echo "FAIL  $*"; failed=1; }

for path in \
  /favicon.ico \
  /robots.txt \
  /wp-login.php \
  /en/no-such-file.txt \
  /images/no-such-image.png \
  /_next/static/chunks/no-such-script.js; do
  before="$(log_lines "$@")"
  status="$(ask "${path}")"
  sleep 1
  written=$(($(log_lines "$@") - before))
  answer="$(head -c 200 "${body}" | tr '\n' ' ')"
  if [[ "${status}" != "404" || "${answer}" != "Not found" ]]; then
    bad "${path}: HTTP ${status}, $(wc -c <"${body}" | tr -d ' ') bytes; expected 404 and \"Not found\""
  elif ! grep -qi '^cache-control:.*no-store' "${headers}"; then
    bad "${path}: answered well, but the answer may be kept ($(grep -i '^cache-control:' "${headers}" | tr -d '\r'))"
  elif [[ "${written}" -ne 0 ]]; then
    bad "${path}: answered well, but wrote ${written} line(s) in the log"
  else
    echo "ok    ${path}"
  fi
  if [[ "${written}" -ne 0 ]]; then
    echo "      in the log: $("$@" 2>&1 | tail -n "${written}" | grep -v '^[[:space:]]*$' | head -1 | cut -c1-110)"
  fi
done

path=/images/image-placeholder.png
status="$(ask "${path}")"
if [[ "${status}" == "200" && "$(head -c 4 "${body}" | tail -c 3)" == "PNG" ]]; then
  echo "ok    ${path} is served"
else
  bad "${path}: HTTP ${status}; the file exists and has to be served"
fi

path=/en/objects/no%252Esuch%252Eobject
status="$(ask "${path}")"
if [[ "${status}" != "000" && "$(head -c 200 "${body}")" != "Not found" ]]; then
  echo "ok    ${path} goes to its page (HTTP ${status} without a backend)"
else
  bad "${path}: HTTP ${status}, taken for a missing file"
fi

exit "${failed}"
