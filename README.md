# TwinPlay

Line up two or more videos and control them together.

## Install (one time)

1. Copy this `twinplay` folder somewhere permanent, such as `Documents`.
2. Open `edge://extensions` or `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the folder.
4. Pin the TwinPlay icon. Click it to open the control window.

**Updating:** close the TwinPlay window, click the reload arrow on TwinPlay's card on the
extensions page, then reload any video tabs and open TwinPlay again.

## Watching inside TwinPlay

| Your video | Where the picture is | Sound wave |
|---|---|---|
| A file on this computer (**Open file**) | Inside TwinPlay | Automatic |
| A direct video link (ends in `.mp4`, `.webm`, …) | Inside TwinPlay, if the browser can play it | Automatic, if the host allows it |
| A website (YouTube, Patreon, …) | Its own tab; **Show here + sound wave** adds a live view | After you share the tab |
| A protected (DRM) service | Its own tab only | Optional tab share, if the site allows it |
| VLC or a Windows app | Its own window | None |

Websites aren't embedded: many refuse it (YouTube shows "Error 153" inside an extension),
and TwinPlay couldn't control the ones that do load. TwinPlay doesn't work around those
restrictions or DRM.

The live view is the tab-sharing picture, so in the share dialog pick **that video's tab**
and leave tab audio on. The sound still comes from the tab. The view is cropped to the video
where possible, including players in embedded frames. If the position can't be determined,
the whole tab is shown instead. The crop follows the player as the tab scrolls or resizes.

**Sharing is optional.** Playing, pausing, seeking and lining up work without it; share only
for a live view or a sound wave. **Stop sharing** (at the top, on the live view or on the card)
ends the live view and keeps the sound wave collected so far. While you share, the browser
shows its own bar for each shared tab. Extensions can't hide those bars.

Drag a video's title onto another video to rearrange the views. Use the arrow buttons to
move them with a keyboard, and drag a view's corner or use **−** / **+** to resize it. **Reset layout** restores
the default. Layout is saved by video-card slot on this device; on narrow windows regular
views temporarily fill the width, while the overlay remains adjustable.

Videos grow with the window. **Full screen** fills the display and **Esc** goes back;
the browser's sharing bars stay visible in full screen.

Use **Layout** above the videos to choose side by side, stacked, or overlay. Overlay puts
the second visible view over the first and shows just the pictures; point at one for its
title and resize controls. Drag the small picture anywhere on it (or use the corner buttons
above), drag its corner to resize, and click **Swap** to trade background and small picture.
Other views remain below. This affects only your local view: it does not record or export video.
Drag resizing follows the pointer continuously; **Reset layout** restores the defaults.

## Use

For example, to watch a movie with a reaction, add one to each card. Tap the same line of
dialogue in both with **Tap to sync**, or use **Jump to** to match an on-screen timer and
click **Lock sync**. Press **Space** to pause or play both, and adjust each card's volume.
Choose **Overlay** under Layout to put the reaction over the movie.

1. Click **Open file**, or paste a video link into each card and press Enter. Direct video
   links play inside TwinPlay; other links open in a new tab and fill the card.
   If a website's video doesn't start by itself, press play on it.
2. Or, for videos you already have open: press play on each once, click **Find videos** and pick
   one per card (**+ Add video** for a third or fourth).
3. Line them up (below), then **Space** plays and pauses everything. Get up whenever you like.
   If a tab is lost, open and play it again, then click **Find videos**.

### Lining up

Reaction videos rarely say where they start, so find a moment you can hear or see in both
(a line of dialogue, a door slam, an on-screen timer). Then pick whichever is easiest:

- **Tap to sync** (or **T**): each video plays in turn; press Tap when you hear the same line.
- **Drag a bar** on the timeline. Use the **2 minutes** or **20 seconds** view for fine work.
  Dragging while locked keeps everything locked.
- **By hand:** use the card's buttons or the **Jump to** box, then click **Lock sync**.

Clocks show hundredths of a second. For a precise jump, enter a time such as `62.51`,
`1:02.51`, or `1:02:03.51` and press Enter. Actual accuracy depends on the player;
some Windows apps and VLC may respond less precisely than browser videos.

If the reaction is slightly ahead or behind, use **−0.1 / +0.1** on its card while it plays.
If the reactor pauses or cuts the movie, line up again after that point.

### While watching

- The light on each card shows whether it is in sync.
- The **sound wave** is drawn inside each video's timeline bar, only for parts you have
  played. It is not worked out in advance, so it starts empty. It is there to help you line
  videos up: drag a bar until matching loud moments sit one above the other. The line under
  each lane says what you should be seeing, or why there's nothing and what to try. Use the **20 seconds** or
  **2 minutes** view to see detail; in **Whole video** a few minutes is only a sliver.
  Players inside TwinPlay draw it automatically; websites need their tab shared (see above).
  It is approximate, and disappears when TwinPlay closes or you change that video. Other
  sounds in a shared tab are included, and a muted tab gives a flat line.
  Audio and waveform data stay in memory and aren't saved or uploaded.
  Choose **Full**, **Compact**, or **Hidden** in the timeline header to control its size.
  Compact keeps draggable bars and warnings; Hidden leaves just the header so you can
  bring it back. The choice is remembered on this device.
- **V** swaps the volumes, so you can switch between hearing the movie and the reaction.
- Locked videos are saved under **Recent watches**. Click **Resume** to reopen them where you
  stopped, or click a name to change it.

| Key (default) | Action |
|---|---|
| Space | Play / pause all |
| ← → | Skip all by 10 seconds |
| [ ] | Shift the last card you touched by 0.1 s |
| V | Swap volumes |
| T | Tap to sync (TwinPlay window only) |
| Ctrl+Shift+9, or the ⏯ key | Play / pause from any app (change at `edge://extensions/shortcuts`) |

Keys work in the TwinPlay window and in the linked video tabs. Keep the TwinPlay window open.
Use **Change shortcuts** at the bottom of the window to pick your own keys. Choosing a key
that is already used swaps the two, and **Restore default keys** undoes your changes.

**How it works** reopens the three-step guide and its button reference. **Clear all** under Recent watches
removes every saved watch after asking you to confirm.

## Where videos can be

**Browser tabs** (most precise): streaming sites, Patreon, YouTube and so on.
For a video file, drag it into the browser and turn on **Allow access to file URLs**
in the extension's details. Some MKV files have no sound or picture in a browser; use VLC.

**VLC**
1. Tools → Preferences → Show settings: **All** → Interface → Main interfaces → tick **Web**.
2. Under Main interfaces → Lua, set a **Lua HTTP password**.
3. Restart VLC, then type that password under **VLC and other apps** in TwinPlay.

**Other Windows apps** (streaming apps, media players; not part of the store version):
double-click `Start-Helper.cmd`,
then **Find videos**. Only apps that show up in Windows' media controls appear. Timing is
rougher (within a couple of seconds), some apps only allow play/pause, and volume is set
in the Windows volume mixer. A browser shows up here as a single item, so use the tab
entry for anything playing in a browser.

## Limits

- A file opened with **Open file** has to be opened again before you can **Resume** its
  saved watch, because TwinPlay doesn't keep access to your files.
- Netflix uses special handling. Netflix, Disney+ and similar services change their players
  often and may need adjustments.
- Nothing is recorded or downloaded; TwinPlay only presses play, pause, seek and volume.

## How the code is organised

Plain HTML, CSS and JavaScript. No build step: edit a file, then press the reload arrow
on the extension's card.

| File | What's in it |
|---|---|
| `sync.js` | **Start here.** The shared clock and all the syncing rules |
| `panel.html`, `panel.css` | What the control window looks like |
| `panel.js` | What the buttons and keys do |
| `timeline.js` | The draggable timeline |
| `players.js`, `screens.js` | Players and live views inside TwinPlay |
| `waveform.js`, `peak-worklet.js` | The sound wave |
| `tap.js` | Tap to sync |
| `watches.js` | Saving and listing recent watches |
| `shortcuts.js` | Keyboard shortcuts and changing them |
| `time.js` | Formatting and reading times |
| `sources.js` | How to talk to browser tabs, VLC and Windows apps |
| `page.js` | The small bits that run inside video web pages |
| `helper.ps1` | Optional helper for other Windows apps |
| `background.js`, `manifest.json` | Extension setup: icon click and global shortcuts |

Things you might want to change:

- **Skip length** (10 seconds): `actions` in `panel.js`.
- **How strict syncing is**: `TIMING` in `sources.js`.
- **Default keys**: `ACTIONS` in `shortcuts.js`.

## Publishing

`store/` holds the privacy policy, listing text and screenshots. The upload package is the
zip in `dist/`; it leaves out the optional Windows helper, this file and `store/`.
