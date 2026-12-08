# Clawd ✻

**English** · [简体中文](README.zh-CN.md)

A tiny desktop pet for macOS: **Clawd**, the orange pixel critter from the Claude Code
welcome screen, sits behind a little keyboard on your desktop and types along with you.

```
 ▐▛███▜▌
▝▜█████▛▘
  ▘▘ ▝▝
```

![Clawd: idle, typing, holding the mouse, petted, in a hurry, angry, asleep, covering its eyes](docs/preview.png)

> Fan-made and unofficial. Not affiliated with or endorsed by Anthropic.
> Claude and the Clawd character belong to Anthropic.

## What it does

- **Types with you** – press a key in any app and Clawd's little hands hit the matching key; its body sways and bobs with every keystroke.
- **Holds the mouse** – move the cursor (mouse or trackpad) and Clawd leans over to grab the tiny mouse; clicks light up the matching button.
- **Gets impatient, then angry** – type fast for a couple of seconds and Clawd stands up (you can see its feet!) and stomps; keep going and it turns red, an anger mark pops on its head and it pounds the keyboard. Slow down and it calms down. The threshold is adjustable from the menu (4 / 5 / 7 keys per second).
- **Eyes follow your cursor**, blink, and look down at the keyboard while you type.
- **Pet it** – rub the cursor over it: `^ ^` eyes, blush, little hearts.
- **Click it** – it hops, beeps and says something.
- **Naps** after 75 seconds of inactivity and jolts awake when you type again.
- **Covers its eyes while you type a password** (macOS secure input).
- **Speaks your language** – speech bubbles and menus in English, Français or 中文, following your system language.
- Drag it anywhere; right-click it (or the pixel Clawd in the menu bar) for size, sound, always-on-top and click-through.

## Install

Requires **macOS 13 Ventura or later**. Runs natively on Apple silicon and Intel Macs.

### Option 1 – Download the app

1. Download `Clawd.zip` from the [latest release](../../releases/latest) and unzip it.
2. Drag **Clawd.app** into your **Applications** folder.
3. Open it. Because the app is not notarized by Apple, macOS will block it the first time:
   - **macOS 15 Sequoia and later:** open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to the message about Clawd, then confirm.
   - **macOS 13–14:** right-click **Clawd.app** → **Open** → **Open**.

   Or, from Terminal, remove the download quarantine flag:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Clawd.app
   ```

### Option 2 – Build from source

You only need Apple's Command Line Tools (no full Xcode):

```bash
xcode-select --install            # skip if already installed
git clone https://github.com/kev-ye/clawd.git
cd clawd
./scripts/setup-signing.sh        # optional, once: see the tip below
./scripts/build.sh                # builds build/Clawd.app (universal)
cp -R build/Clawd.app /Applications/
open /Applications/Clawd.app
```

> **Tip – grant permission only once.** By default each build is signed ad hoc, so macOS treats every rebuild
> as a new app and you have to grant Accessibility again. `./scripts/setup-signing.sh` creates a self-signed
> code-signing certificate ("Clawd Local Signing") in your login keychain; `build.sh` then signs with it, the
> signing identity stays the same across builds, and the permission sticks. It only affects your own Mac and
> needs no Apple Developer account.

### Allow keyboard access (both options)

Clawd needs **Accessibility** permission to see your keystrokes — it's the only way macOS
lets an app follow typing in other apps.

1. On first launch Clawd asks for it; click **Open System Settings**
   (or go to **System Settings → Privacy & Security → Accessibility**).
2. Turn on **Clawd**.
3. No restart needed — Clawd says *"Access granted, let's go!"* and starts typing along.

> **After updating, or rebuilding without the signing tip above**, macOS treats the new build as a different app.
> If Clawd stops following your typing, remove Clawd from the Accessibility list with **–**,
> then add `/Applications/Clawd.app` again with **+**.

### Start at login (optional)

**System Settings → General → Login Items → Open at Login → +** and pick Clawd.

### Uninstall

Quit Clawd from its menu, delete `/Applications/Clawd.app`, remove it from the Accessibility list, and optionally clear its settings:

```bash
defaults delete local.clawd
```

## Privacy

- Clawd only reads each key's **key code** to decide which key its hand should hit, and only whether a click was **left or right**.
- Nothing is recorded, stored or sent anywhere. The app makes no network requests.
- The only thing saved locally is today's keystroke **count** (shown in the menu).

## How it's made

| Path | What |
| --- | --- |
| `Sources/Clawd/main.swift` | Native shell: transparent always-on-top window, global key/mouse/click monitoring, menus, menu-bar icon, language, settings |
| `web/clawd.js` | Everything about Clawd: pixel sprite, expressions, animation, particles, lines, 8-bit sounds |
| `web/index.html`, `web/style.css` | Scene, keyboard, mouse, speech bubble |
| `scripts/build.sh` | Builds and packages `build/Clawd.app` |
| `scripts/make_icon.swift` | Generates the app icon (`Resources/AppIcon.icns`) |

Clawd's sprite is decoded straight from the terminal block characters above: each character is a 2×2 grid of
quadrants, giving a 16 × 5 quadrant grid; each quadrant is drawn as 2 × 4 pixels (1:2, like a terminal cell),
and every animation snaps to that pixel grid.

**Debugging in a browser:** open `web/index.html` directly — keys, mouse and clicks on the page drive Clawd.

**Screenshots of a given state:**

```bash
build/Clawd.app/Contents/MacOS/Clawd --snapshot out.png --demo angry --lang en --scale 2
# --demo: idle | happy | sleep | cover | surprised | hurry | angry | mouse | type | burst | fast
# --delay <seconds>: wait before taking the snapshot (handy with burst / fast)
```

## License

[MIT](LICENSE)
