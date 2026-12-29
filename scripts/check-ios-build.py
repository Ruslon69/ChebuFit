"""Verify an unpacked, signed ChebuFit .app on macOS, without uploading it."""

import argparse
import datetime
import json
import plistlib
import subprocess
from pathlib import Path


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def plist(*args):
    return plistlib.loads(subprocess.check_output(args))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    parser.add_argument("--target", required=True, choices=["device", "testflight"])
    args = parser.parse_args()
    app = args.app
    config = json.loads((Path(__file__).resolve().parents[1] / "app.json").read_text())["expo"]
    ios = config["ios"]
    info = plistlib.loads((app / "Info.plist").read_bytes())
    subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
    entitlements = plist("codesign", "-d", "--entitlements", "-", "--xml", app)
    profile = plist("security", "cms", "-D", "-i", app / "embedded.mobileprovision")
    expiration = profile["ExpirationDate"].replace(tzinfo=datetime.timezone.utc)
    check(expiration > datetime.datetime.now(datetime.timezone.utc), "Expired profile")
    expected = {
        "CFBundleIdentifier": ios["bundleIdentifier"],
        "CFBundleDisplayName": config["name"],
        "CFBundleShortVersionString": config["version"],
        "CFBundleVersion": ios["buildNumber"],
        "CFBundleDevelopmentRegion": "ru",
    }
    for key, value in expected.items():
        check(info.get(key) == value, f"Unexpected {key}")
    for locale in ("ru", "en"):
        check(locale in info.get("CFBundleLocalizations", []), f"Missing {locale} localization")
        strings = app / f"{locale}.lproj" / "InfoPlist.strings"
        check(strings.is_file(), f"Missing {locale} permission prompts")
        prompts = plist("plutil", "-convert", "xml1", "-o", "-", strings)
        expected_prompt = config["locales"][locale]["ios"]["NSCameraUsageDescription"]
        check(prompts.get("NSCameraUsageDescription") == expected_prompt,
              f"Unexpected {locale} camera prompt")
        for key in ("NSMicrophoneUsageDescription", "NSUserTrackingUsageDescription"):
            check(key not in prompts, f"Unexpected {locale} {key}")
    check(1 in info["UIDeviceFamily"], "Missing iPhone support")
    check(info.get("CFBundleIcons", {}).get("CFBundlePrimaryIcon"), "Missing primary icon")
    check((app / "Assets.car").stat().st_size > 0, "Empty asset catalog")
    bundle = (app / "main.jsbundle").read_bytes()
    check(bundle, "Empty JS bundle")
    for marker in (b"ChebuStoreShot", b"com.chebufit.storepreview.s9", b"storeFixtures"):
        check(marker not in bundle, "Unexpected App Store preview code in JS bundle")
    camera = next(p[1] for p in config["plugins"] if isinstance(p, list) and p[0] == "expo-camera")
    check(info.get("NSCameraUsageDescription") == camera["cameraPermission"]
          and "штрихкод" in info["NSCameraUsageDescription"], "Unexpected camera prompt")
    check("NSMicrophoneUsageDescription" not in info, "Unexpected microphone access")
    check("NSUserTrackingUsageDescription" not in info, "Unexpected tracking prompt")
    manifests = list(app.rglob("PrivacyInfo.xcprivacy"))
    check(app / "PrivacyInfo.xcprivacy" in manifests, "Missing app privacy manifest")
    for manifest in manifests:
        privacy = plistlib.loads(manifest.read_bytes())
        check(not privacy.get("NSPrivacyTracking"), f"Tracking declared in {manifest}")

    identifier = entitlements.get("application-identifier")
    check(identifier in [prefix + "." + ios["bundleIdentifier"]
                         for prefix in profile["ApplicationIdentifierPrefix"]], "App ID mismatch")
    check(identifier == profile["Entitlements"]["application-identifier"], "Profile ID mismatch")
    check(entitlements["com.apple.developer.team-identifier"] in profile["TeamIdentifier"],
          "Team mismatch")
    devices = bool(profile.get("ProvisionedDevices"))
    check(not profile.get("ProvisionsAllDevices"), "Enterprise profile")
    if args.target == "testflight":
        check(not devices, "Device-limited profile cannot be used for TestFlight")
        check(not entitlements.get("get-task-allow"), "Debugging enabled")
        check(profile["Entitlements"].get("beta-reports-active") is True,
              "Missing App Store distribution entitlement")
    else:
        check(devices, "Expected a device profile")
    print(json.dumps({**expected, "target": args.target, "profileExpires": expiration.isoformat(),
                      "privacyManifests": len(manifests), "deviceLimited": devices,
                      "jsBundleBytes": (app / "main.jsbundle").stat().st_size}, indent=2))


if __name__ == "__main__":
    main()
