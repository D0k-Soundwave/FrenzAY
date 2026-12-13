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
    sudo apt-get install -y --no-install-recommends pipewire pipewire-pulse wireplumber pulseaudio-utils rtkit >/dev/null
    nohup setsid pipewire > "$dir/pipewire.log" 2>&1 &
    sleep 1
    nohup setsid wireplumber > "$dir/wireplumber.log" 2>&1 &
    nohup setsid pipewire-pulse > "$dir/pipewire-pulse.log" 2>&1 &
    for _ in $(seq 50); do [ -S "$dir/pulse/native" ] && break; sleep 0.1; done
    pw-cli create-node adapter '{ factory.name = support.null-audio-sink node.name = stand_in media.class = Audio/Sink object.linger = true audio.position = [ FL FR ] priority.session = 1009 priority.driver = 1009 }' >/dev/null
    for _ in $(seq 50); do PULSE_SERVER="$server" pactl list short sinks | grep -q stand_in && break; sleep 0.1; done
    PULSE_SERVER="$server" pactl set-default-sink stand_in
    ;;
  *) echo "unknown kind: $kind" >&2; exit 2 ;;
esac
for _ in $(seq 50); do [ -S "$dir/pulse/native" ] && break; sleep 0.1; done
PULSE_SERVER="$server" pactl info | grep -E 'Server Name|Default Sink'
ps -eLo pid,tid,cls,rtprio,ni,comm | grep -E 'pulse|pipewire|wireplumber' || true
if [ -n "${GITHUB_ENV:-}" ]; then echo "STAND_IN_SOUND=$server" >> "$GITHUB_ENV"; fi
echo "STAND_IN_SOUND=$server"
