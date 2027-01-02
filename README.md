# TwinPlay

Watch a movie and a reaction together, and pause both when you need a break.

![TwinPlay showing an animated test reaction in the corner of a generated video](docs/screenshots/5-overlay.png)
*My favorite part: the reaction-style overlay. These are original generated test videos.*

## About me

I was kinda bummed about having to use two devices to watch a movie and a reaction, so I
had Copilot help me make this instead. I wanted to watch Patreon videos alongside the movie;
the idea was for it to work with any streaming service, so hopefully it does!

I'll be honest: I haven't fully tested it on every streaming network, including Hulu,
Netflix, and Amazon Prime. But in my experience it definitely works with YouTube, like
1000%! Different sites and players can change, so your experience may vary. TwinPlay
doesn't bypass site restrictions or DRM, and it doesn't record or download videos.

The overlay is my favorite: pop one video in the corner like a reaction channel, or swap
them around. It's pretty cool (I think, at least). I thought it could be a little brighter,
so now you can adjust the theme's brightness.

I'm super open to feedback! I basically tried to vibe code this, and I'm not sure whether
it's a helpful tool or a clunky mess of a user interface. If anything is confusing or
doesn't work, [let me know on GitHub Issues](https://github.com/SSuperJEB/TwinPlay/issues)
and I can try to fix or declutter it.

## Get started

The screenshots below are from an earlier test build, using original generated videos—not
movie or creator footage. Some controls may look different now.

### 1. Install

1. Download **twinplay-1.6.1.zip** from the [latest release](https://github.com/SSuperJEB/TwinPlay/releases/latest)
   under **Assets**. Don't choose the source-code zip.
2. Unzip it to a folder you can keep. The folder you select must directly contain
   `manifest.json`.
3. Open `edge://extensions` in Edge or `chrome://extensions` in Chrome. Turn on
   **Developer mode**, click **Load unpacked**, and select that folder.
4. Pin TwinPlay from the extensions menu and click it to open the control window.

TwinPlay isn't in an extension store yet. Keep the unzipped folder where it is after installation.

### 2. Pick your videos

Open the movie and reaction in separate tabs and press play on each once. In TwinPlay,
click **Find videos**, then choose one video in each card. Find videos refreshes the list;
it doesn't choose for you. You can also paste links or use **Open file**.

![Two generated test videos side by side in TwinPlay, with playback controls and the timeline below](docs/screenshots/1-synced.png)
*Two test videos side by side.*

### 3. Line them up

Click **Tap to sync**, then tap when you hear the same line in each video. Once they're
locked, **Space** or the big play button pauses and plays them together.

You can also match an on-screen timer with **Jump to**, then click **Lock sync**—or drag
a timeline bar to line up matching moments. Use **−0.1 / +0.1** for small adjustments.

![TwinPlay timeline with two labeled sound-wave lanes and per-video controls](docs/screenshots/3-timeline.png)
*The sound wave builds while the generated test videos play; it isn't a pre-made map.*

### 4. Try the reaction-style overlay

To see website videos inside TwinPlay, choose **Show here + sound wave** on each card and
share the correct tab; enable tab audio for the wave. Sharing is **optional for sync**.
Choose **Layout → Overlay**, drag the smaller picture to a corner, and use **Swap** to
switch which picture is in front. You can resize it or use **Reset layout**.

![Overlay layout showing a generated reaction character over a generated road scene](docs/screenshots/5-overlay.png)
*A generated test reaction over a generated test scene.*

<details>
<summary><b>More controls, sharing, and sound wave</b></summary>

- **Look** holds everything about appearance: **Brightness**, **Accent** colour, the background
  and your own cutout. **Reset look** restores the defaults and removes your pictures.
  **Full screen** expands TwinPlay; press **Esc** to exit.
- The background can be a moving pattern (polygon lattice, skulls, ducks, money or dinosaurs)
  that bends toward your pointer. Set its **Hue**, **Size** and **Spin**, pause it, or switch it
  off. Reduced motion keeps it still and turns it off by default.
  Under **Picture** you can use your own PNG, JPEG, WebP or GIF (under 5 MB, shown as a still
  image). It is saved only on your device; **Remove picture** deletes it.
- **Popcorn Panic**, a mini game at the bottom of the page: steer the bucket with your mouse or
  finger, catch popcorn and dodge ringing phones for 45 seconds. It pauses when closed or out
  of view, and your best score is saved on your device.
- **Mascot:** drag the logo around the header and let go to watch it bounce back.
- **Your cutout** takes a transparent PNG or WebP (under 2 MB, resized to 320 px). Use it in the
  background, beside the title and Look button, or both, and set its **Size**. It is saved only
  on your device.
- Each card shows **Synced**, **Slightly off**, or **Correcting** when its timing can be checked.
- **+ Add video** adds a card and unlocks sync; **Remove** removes a card and unlocks it.
  **Unlock** pauses and releases the videos.
- **−10 / +10** skip all locked videos by 10 seconds. Adjust each card's volume or use
  **Swap volume** to change which is louder.
- **Side by side** at the top arranges selected browser tabs in their own windows; the
  **Layout** menu controls the views inside TwinPlay.
- Files opened with **Open file** and compatible direct video links can play inside TwinPlay.
  Website videos stay in their tabs; sharing adds a live view when the site allows it.
- The browser's sharing bar can't be hidden by TwinPlay. The live view crops to the player
  when possible, otherwise it shows the whole tab. Protected video may not appear.
  **Stop sharing** ends the live view but keeps the wave collected so far until you close
  TwinPlay or change the video.
- Each timeline lane shows approximate loudness only as its video plays. Local files draw
  automatically; websites need tab sharing and audio. The wave stays in memory and isn't
  uploaded. Zoom with **2 minutes** or **20 seconds**, or choose **Full**, **Compact**, or
  **Hidden** in the timeline header; Hidden leaves the header so you can bring it back.
- **Recent watches** saves a locked session for **Resume**. Reopen local files first;
  TwinPlay doesn't keep file access. Open **Sync preset and bookmarks** to save an alignment
  for that pair or mark a moment. Resume that watch before applying either. Saving a preset
  keeps the watch beyond the eight most recent; otherwise old watches and their bookmarks
  may be removed. **Clear all** removes watches, presets and bookmarks.
- If a video disconnects while locked, TwinPlay tries to pause the others and reconnect.
  Once it returns, the videos stay paused until you press Play. If it doesn't return, use
  **Find videos** and line them up again. Some players may not respond.
- **Support report** helps when you're asking for help. Click **Generate report** for a
  short summary that stays on your computer; nothing is uploaded or sent. It leaves out
  video names, links, file names, passwords and watch history. Read it, then copy and
  share it only if you're asking for help.
- **How it works** opens the in-app guide and button explanations.

| Default key | What it does |
|---|---|
| Space | Play or pause all locked videos |
| ← / → | Skip back / forward 10 seconds |
| [ / ] | Nudge the last touched card by 0.1 seconds |
| V | Swap volume |
| T | Tap during Tap to sync |
| Ctrl+Shift+9 or media play/pause | Play or pause from any app |

Open **Keyboard shortcuts** near the bottom of TwinPlay to change in-app keys. Change the global
shortcut in your browser's extension shortcut settings.

</details>

<details>
<summary><b>Something not working? Updates and troubleshooting</b></summary>

- **A video isn't listed:** play it in its own tab first, then click **Find videos**. Some
  sites or players may not expose controls TwinPlay can use.
- **No live view or wave:** share the right tab with tab audio on and check it isn't muted.
  Some sites or protected video may prevent a usable view or sound.
- **The wave is empty:** it only draws while audio plays. Wait for a loud moment, or use
  **Tap to sync** or the card controls instead.
- **The videos drift:** match a clear line or timer, adjust **−0.1 / +0.1**, and line them
  up again after a reaction pauses or skips. Timing depends on the player.
- **A file won't play:** VLC (originally VideoLAN Client) is a free video player that may
  be able to play it. TwinPlay can control a video already open in VLC, but the picture
  stays in VLC and there's no sound wave in TwinPlay. Setting names may vary by VLC version:

  1. In VLC, open **Tools → Preferences**. Under **Show settings**, choose **All**.
  2. Under **Interface → Main interfaces**, tick **Web** to let TwinPlay control VLC.
  3. Under **Interface → Main interfaces → Lua**, find **Lua HTTP** and set a new password
     you don't use elsewhere. TwinPlay saves this password on your computer without encryption.
     Click **Save**, then close and reopen VLC.
  4. Open and play your movie file in VLC. In TwinPlay, open **VLC**, enter the same password,
     click **Find videos**, and choose **VLC player** on a video card.
- **Updating:** close TwinPlay, replace the extracted files with the new release, press
  **Reload** on its extensions-page card, reload the video tabs, and reopen TwinPlay.

The release zip does not include the optional Windows-app helper from the source repository.
Still stuck or have an idea? [Open an issue](https://github.com/SSuperJEB/TwinPlay/issues).

</details>

## Privacy and license

TwinPlay uses browser permissions to find and control videos in open tabs. Recent watches,
layout and settings are stored locally; shared tab audio and pictures are used live, not
uploaded or saved. See the [privacy policy](docs/privacy-policy.md). Licensed under the
[MIT License](LICENSE).

## Source layout

| Folder | Contents |
|---|---|
| `src/ui/` | The TwinPlay window: page, styles, timeline, background, mascot and game |
| `src/sync/` | Video sources, players, sync engine, sound wave and saved watches |
| `src/extension/` | Service worker and the script injected into video tabs |
| `assets/` | Icons |
| `docs/` | Privacy policy, store listing and screenshots |
| `tests/` | Node tests |

`manifest.json` stays at the root, so the whole folder still loads as an unpacked extension.
