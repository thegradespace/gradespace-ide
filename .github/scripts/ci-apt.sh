#!/usr/bin/env bash
# Gradespace CI's Ubuntu packages.
#   ci-apt.sh start [package...]  refresh the package lists and install packages in the background
#   ci-apt.sh wait                wait for that, print its log, and fail if it failed
# Start it before setup-ci-deps so the downloads overlap the Vite+ install; wait before anything
# else uses apt, such as `playwright install --with-deps`.
set -uo pipefail

log="$RUNNER_TEMP/ci-apt.log"
status="$RUNNER_TEMP/ci-apt.status"

case "${1-}" in
  start)
    shift
    # Nothing CI installs comes from packages.microsoft.com, and a 403 from it once failed
    # `apt-get update` for a whole job.
    sudo find /etc/apt/sources.list.d -maxdepth 1 -type f \( -name '*.list' -o -name '*.sources' \) \
      -exec grep -l 'packages\.microsoft\.com' {} + | xargs -r sudo rm -f

    # apt waits 120s on a stalled server before trying the runner's next mirror, which once
    # stretched one job's installs to 11 minutes. Skip indexes no install here reads.
    # Playwright's own `apt-get update` reads this file too.
    printf '%s\n' \
      'Acquire::http::Timeout "15";' \
      'Acquire::https::Timeout "15";' \
      'Acquire::Languages "none";' \
      'Acquire::IndexTargets::deb::DEP-11::DefaultEnabled "false";' \
      'Acquire::IndexTargets::deb::CNF::DefaultEnabled "false";' \
      | sudo tee /etc/apt/apt.conf.d/80-gradespace-ci > /dev/null

    rm -f "$status"
    (
      # A mirror mid-sync can serve an index that does not match its InRelease
      # ("Mirror sync in progress?"). A later try usually reaches a synced host.
      update() { sudo apt-get update; }
      { update || { sleep 10 && update; } || { sleep 10 && update; }; } &&
        if (($#)); then sudo apt-get install -y "$@"; fi
      echo "$?" > "$status"
    ) > "$log" 2>&1 < /dev/null &
    ;;
  wait)
    until [[ -s $status ]]; do sleep 1; done
    cat "$log"
    exit "$(cat "$status")"
    ;;
  *)
    echo "usage: $0 start [package...] | wait" >&2
    exit 2
    ;;
esac
