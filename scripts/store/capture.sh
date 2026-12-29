#!/bin/bash
# Interactive visual review of the external ChebuFit device set, inside the ordinary Mac queue.
# The device set on the SSD is separate from the Mac's default simulator inventory.
set -euo pipefail
device=$1
kind=$2
root=/Volumes/ChebuFitStudio/Devices
app="$PWD/DerivedData/Build/Products/Release-iphonesimulator/ChebuFit.app"
bundle=com.chebufit.storepreview.s9
test "$(plutil -extract CFBundleIdentifier raw -o - "$app/Info.plist")" = "$bundle"
test -x ./posters
test -t 0
case "$kind" in
    iphone) model="iPhone-17-Pro-Max";;
    ipad) model="iPad-Pro-13-inch-M5-12GB";;
    *) exit 2;;
esac
sim() { xcrun simctl --set "$root" "$@"; }
check() {
    sim list devices -j | python3 -c '
import json,sys
devices=[d for group in json.load(sys.stdin)["devices"].values() for d in group]
target=[d for d in devices if d["udid"]==sys.argv[1]]
assert len(target)==1 and target[0]["name"]=="ChebuFit Store "+sys.argv[2]
assert target[0]["deviceTypeIdentifier"]=="com.apple.CoreSimulator.SimDeviceType."+sys.argv[3]
assert target[0]["state"]==sys.argv[4] and target[0]["isAvailable"]
assert all(d["state"]=="Shutdown" or d==target[0] for d in devices)
' "$device" "$kind" "$model" "$1"
}
check Shutdown
test -z "$(xcrun simctl list devices booted | grep '(Booted)' || true)"
mkdir -p "shots/$kind" "proof/$kind"
sim boot "$device"
sim bootstatus "$device"
check Booted
sim install "$device" "$app"
take() {
    local lang="$1" scene="$2" name="$1-$2.png"
    local langlist="($lang)"
    sim launch --terminate-running-process "$device" "$bundle" -ChebuStoreShot "$lang-$scene" -AppleLanguages "$langlist"
    sleep "${3:-12}"
    sim io "$device" screenshot --type=png "shots/$kind/$name"
    ./posters proof "shots/$kind/$name" "proof/$kind/$name"
    echo "Captured $kind $name"
}
take ru today 16
while true; do
    echo "Review $kind before continuing"
    read -r action
    case "$action" in
        series)
            for lang in ru en; do
                for scene in today food library timer progress; do
                    if [[ "$lang-$scene" != "ru-today" ]]; then take "$lang" "$scene"; fi
                done
            done;;
        ru-*|en-*)
            if [[ "$action" =~ ^(en|ru)-(today|food|library|timer|progress)$ ]]; then
                take "${action%%-*}" "${action#*-}" 16
            fi;;
        finish)
            check Booted
            sim shutdown "$device"
            check Shutdown
            echo "Finished $kind"
            exit 0;;
        *) echo "Use series, a single scene, or finish";;
    esac
done
