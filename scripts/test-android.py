"""Essaie l'application sur le téléphone ou le simulateur branché : démarrage hors connexion, jeu, bouton retour, sauvegarde."""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

APP = "com.tebayai.filon"
APK = "android/app/build/outputs/apk/release/app-release.apk"
OUT = Path("captures")
OUT.mkdir(exist_ok=True)


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, capture_output=True, timeout=120).stdout


def shell(cmd):
    return adb("shell", cmd, check=False).decode(errors="replace")


def shot(name):
    (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def screen():
    """Éléments visibles : liste de (texte, x1, y1, x2, y2)."""
    shell("rm -f /data/local/tmp/ui.xml; uiautomator dump /data/local/tmp/ui.xml")
    found = []
    for node in re.findall(r"<node [^>]*>", shell("cat /data/local/tmp/ui.xml")):
        text = " ".join(re.findall(r' (?:text|content-desc)="([^"]*)"', node)).strip()
        box = re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', node)
        if text and box:
            found.append((text, *map(int, box.groups())))
    return found


def wait(text, seconds=60, gone=False):
    end, seen = time.time() + seconds, []
    while time.time() < end:
        seen = screen()
        match = next((e for e in seen if text in e[0]), None)
        if bool(match) != gone:
            return match or True
        time.sleep(1)
    shot("echec")
    print("\n".join(e[0] for e in seen))
    crash = "\n".join(line for line in shell("logcat -d").splitlines() if re.search(r" [EF] AndroidRuntime|DEBUG  |chromium|Capacitor", line))
    print(crash[-4000:])
    print(f"::error::Android : « {text} » {'toujours présent' if gone else 'introuvable'}")
    sys.exit(1)


def ok(what):
    print(f"::notice::Android {shell('getprop ro.build.version.release').strip()} : {what}")


def tap(text):
    _, x1, y1, x2, y2 = wait(text)
    shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")


def start(expected="Mine"):
    shell(f"am start -W -n {APP}/.MainActivity")
    wait(expected)


def record():
    """Lit « Blocs cassés » dans le menu du jeu, qui reste ouvert."""
    tap("Menu")
    wait("Blocs cassés")
    texts = [e[0] for e in screen()]
    return texts[next(i for i, t in enumerate(texts) if t == "Blocs cassés") + 1]


adb("install", "-r", APK)
shell("svc wifi disable; svc data disable")
webview = int(re.search(r"Current WebView package.*?, (\d+)\.", shell("dumpsys webviewupdate"))[1])
if webview < json.loads(Path("capacitor.config.json").read_text())["android"]["minWebViewVersion"]:
    start("Une mise à jour est nécessaire")
    shot("1-demarrage")
    ok(f"WebView {webview} trop ancienne, l'application propose la mise à jour")
    sys.exit()
start()
time.sleep(2)
shot("1-demarrage")
ok(f"démarre sans connexion (WebView {webview})")

_, x1, y1, x2, y2 = wait("Mine")
x, y = x1 + (x2 - x1) * 7 // 12, y1 + int((y2 - y1) * 0.58 + (x2 - x1) / 12)
for _ in range(3):
    shell(f"input swipe {x} {y} {x} {y} 5000")
shot("2-jeu")
blocks = record()
wait("sur ce téléphone")
shot("3-menu")
if blocks == "0":
    print("::error::Aucun bloc cassé")
    sys.exit(1)
ok(f"creuse au doigt ({blocks} blocs)")

shell("input keyevent BACK")
wait("Blocs cassés", 20, gone=True)
ok("le bouton retour ferme le menu")
tap("Boutique")
tap("Diamants")
wait("Vérifie ta connexion")
shot("4-boutique")
ok("la boutique de diamants s'ouvre sans connexion")
shell("input keyevent BACK")
wait("Vérifie ta connexion", 20, gone=True)
shell("input keyevent BACK")
time.sleep(3)
if APP in shell("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'"):
    print("::error::Le bouton retour n'a pas mis le jeu en arrière-plan")
    sys.exit(1)
ok("le bouton retour met ensuite le jeu en arrière-plan")

shell(f"am force-stop {APP}")
start()
after = record()
shot("5-reprise")
if after != blocks:
    print(f"::error::Partie perdue : {blocks} blocs avant, {after} après")
    sys.exit(1)
ok("la partie est conservée après fermeture")
