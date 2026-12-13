#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# A test tool for the CI runners, not part of the app. The runners have no
# sound device, and Firefox plays only through a sound server, so play never
# moves on there. This starts a stand-in sound server with a null sink:
# nothing is heard, the timing is real. It runs in a folder of its own, so
# no browser finds it by itself: the browser tests give its address to
# Firefox only (tests/helpers/sound-device.js), and Chromium keeps its own
# output, which keeps time.
#
#   stand-in-sound.sh pulse         PulseAudio, as installed
#   stand-in-sound.sh pulse-tuned   PulseAudio with a larger buffer and
#                                   real-time scheduling (rtkit for the
#                                   browsers' sound threads, SCHED_FIFO for
#                                   the server's own)
#   stand-in-sound.sh pipewire      PipeWire with its PulseAudio layer
#
# Puts STAND_IN_SOUND (the server's address) in the job's environment.
set -euo pipefail
kind="${1:-pulse}"
dir="${RUNNER_TEMP:-/tmp}/stand-in"
mkdir -p "$dir" "$HOME/.config/pulse"
chmod 700 "$dir"
# A browser that finds no server must not start one of its own.
echo "autospawn = no" > "$HOME/.config/pulse/client.conf"
export XDG_RUNTIME_DIR="$dir"
server="unix:$dir/pulse/native"
# On a failure, the servers' own words.
trap 'status=$?; if [ $status -ne 0 ]; then tail -n 30 "$dir"/*.log 2>/dev/null || true; fi' EXIT

# Waits up to five seconds for a command to succeed.
wait_for() {
  local _
  for _ in $(seq 50); do "$@" >/dev/null 2>&1 && return 0; sleep 0.1; done
  return 1
}

# PipeWire, WirePlumber and the PulseAudio layer on a session bus of their
# own (the runner has none, and without one PipeWire cannot load its bus
# modules). The bus stays with the servers: its address is not given to
# the browsers. Sets why on a failure, peak on success.
start_pipewire() {
  why=
  rm -rf "$dir/pulse" "$dir"/pipewire-0* "$dir/bus" "$dir"/*.log "$dir"/*.raw
  if ! dbus-daemon --session --fork --nopidfile --address="unix:path=$dir/bus" \
      --print-pid=3 3>"$dir/bus.pid" >/dev/null; then
    why="no session bus"; return 1
  fi
  export DBUS_SESSION_BUS_ADDRESS="unix:path=$dir/bus"
  export PULSE_SERVER="$server"
  nohup setsid pipewire > "$dir/pipewire.log" 2>&1 &
  wait_for test -S "$dir/pipewire-0" || { why="PipeWire did not start"; return 1; }
  nohup setsid wireplumber > "$dir/wireplumber.log" 2>&1 &
  nohup setsid pipewire-pulse > "$dir/pipewire-pulse.log" 2>&1 &
  wait_for pactl info || { why="the PulseAudio layer did not answer"; return 1; }
  pw-cli create-node adapter '{ factory.name = support.null-audio-sink node.name = stand_in media.class = Audio/Sink object.linger = true audio.position = [ FL FR ] priority.session = 1009 priority.driver = 1009 }' >/dev/null \
    || { why="the null sink could not be made"; return 1; }
  wait_for sink_listed || { why="the null sink did not appear"; return 1; }
  # The default sink can be set only once WirePlumber has published its
  # default-device record; until then the PulseAudio layer answers
  # "Not supported". Try until the default is ours.
  wait_for set_default || { why="the null sink could not be made the default"; return 1; }
  tone_heard || { why="a test tone did not reach the null sink (${peak:-nothing recorded})"; return 1; }
}

sink_listed() { grep -q stand_in <<<"$(pactl list short sinks)"; }

set_default() {
  pactl set-default-sink stand_in && grep -q "^Default Sink: stand_in$" <<<"$(pactl info)"
}

# Plays half a second of a 440 Hz tone into the null sink while recording
# its monitor, and checks the recording holds the tone.
tone_heard() {
  local fmt=(--raw --format=s16le --rate=48000 --channels=2)
  peak=
  python3 -c '
import math, struct, sys
r = 48000
with open(sys.argv[1], "wb") as f:
    for i in range(r // 2):
        v = int(8000 * math.sin(2 * math.pi * 440 * i / r))
        f.write(struct.pack("<hh", v, v))
' "$dir/tone.raw" || return 1
  timeout 3 parec "${fmt[@]}" -d stand_in.monitor > "$dir/heard.raw" 2>/dev/null &
  local rec=$!
  sleep 0.3
  pacat "${fmt[@]}" -d stand_in < "$dir/tone.raw" || { wait "$rec" || true; return 1; }
  wait "$rec" || true
  peak=$(python3 -c '
import array, sys
d = open(sys.argv[1], "rb").read()
a = array.array("h"); a.frombytes(d[: len(d) // 2 * 2])
print("peak %d of 8000 in %d bytes" % (max((abs(x) for x in a), default=0), len(d)))
' "$dir/heard.raw") || return 1
  local level=${peak#peak }; level=${level%% *}
  [ "$level" -gt 1000 ]
}

stop_pipewire() {
  pkill -x pipewire-pulse || true
  pkill -x wireplumber || true
  pkill -x pipewire || true
  if [ -s "$dir/bus.pid" ]; then kill "$(cat "$dir/bus.pid")" 2>/dev/null || true; fi
  sleep 0.5
}

case "$kind" in
  pulse)
    sudo apt-get install -y --no-install-recommends pulseaudio >/dev/null
    pulseaudio -n --daemonize=yes --exit-idle-time=-1 \
      --load="module-null-sink sink_name=stand_in" \
      --load="module-native-protocol-unix"
    ;;
  pulse-tuned)
    sudo apt-get install -y --no-install-recommends pulseaudio rtkit >/dev/null
    cat > "$HOME/.config/pulse/daemon.conf" <<'EOF'
high-priority = yes
nice-level = -11
realtime-scheduling = yes
realtime-priority = 9
exit-idle-time = -1
default-fragments = 8
default-fragment-size-msec = 25
EOF
    pulseaudio -n --daemonize=yes \
      --load="module-null-sink sink_name=stand_in" \
      --load="module-native-protocol-unix"
    # Every thread of the server, the sink's own included, at real-time
    # priority, whatever rtkit allowed.
    sudo chrt -a -f -p 50 "$(pgrep -x pulseaudio)"
    ;;
  pipewire)
    sudo apt-get install -y --no-install-recommends pipewire pipewire-pulse wireplumber pulseaudio-utils rtkit dbus-daemon >/dev/null
    # The set-up, not the tests, is tried again: a stand-in that never
    # comes up stops the job here, with the servers' own words.
    up=
    for attempt in 1 2 3; do
      if start_pipewire; then up=1; break; fi
      echo "Stand-in sound set-up, attempt $attempt of 3: $why" >&2
      tail -n 30 "$dir"/*.log 2>/dev/null || true
      stop_pipewire
    done
    if [ -z "$up" ]; then
      echo "::error::The stand-in sound device did not come up in 3 attempts: $why"
      exit 1
    fi
    echo "Stand-in sound set-up: up on attempt $attempt of 3, test tone heard ($peak)"
    # The servers' complaints about the bus, if any, even on success.
    echo "Stand-in sound set-up: $(cat "$dir"/*.log | grep -ci 'session bus\|D-Bus' || true) bus complaints in the servers' logs"
    ;;
  *) echo "unknown kind: $kind" >&2; exit 2 ;;
esac
for _ in $(seq 50); do [ -S "$dir/pulse/native" ] && break; sleep 0.1; done
PULSE_SERVER="$server" pactl info | grep -E 'Server Name|Default Sink'
ps -eLo pid,tid,cls,rtprio,ni,comm | grep -E 'pulse|pipewire|wireplumber' || true
if [ -n "${GITHUB_ENV:-}" ]; then echo "STAND_IN_SOUND=$server" >> "$GITHUB_ENV"; fi
echo "STAND_IN_SOUND=$server"
