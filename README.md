# TwinPlay

## About me

I was kinda bummed about having to use two devices to watch a movie and a reaction, so I
had Copilot help me make this instead. I wanted to watch Patreon videos alongside the movie;
the idea was for it to work with any streaming service, so hopefully it does!

I'll be honest: I haven't fully tested it on every streaming network, including Hulu,
Netflix, and Amazon Prime. But in my experience it definitely works with YouTube, like
1000%! Different sites and players can change, though, so your experience may vary.
TwinPlay doesn't bypass site restrictions or DRM, and it doesn't record or download videos.

My favorite feature is the overlay: I can pop one video in the corner like a reaction
channel, with the movie behind it, or swap them around. It's pretty cool (I think, at least).
I thought it could be a little brighter, so there are now Dark, Dim, and Light themes.

I'm super open to feedback. If you have an issue or it's too hard to use, please
[let me know on GitHub Issues](https://github.com/SSuperJEB/TwinPlay/issues). I wasn't
really sure whether this would be a helpful tool or a clunky mess of a user interface.
I basically tried to vibe code it, but I can always go back and fix things or declutter
anything that looks crazy.

## What it looks like

These screenshots are from an earlier test build using original generated videos, not movie
or creator footage. Some controls may look different now.

![TwinPlay overlay with an animated test reaction in the corner](store/screenshots/5-overlay.png)
*Overlay layout: one test video in the corner of another.*

![TwinPlay showing two generated test videos side by side](store/screenshots/1-synced.png)
*Side-by-side test videos and the timeline.*

![TwinPlay timeline with two colored sound waves](store/screenshots/3-timeline.png)
*Timeline and sound waves from the generated test videos.*

## Download and install

TwinPlay isn't in an extension store yet. You'll load it into Edge or Chrome yourself:

1. Open the [latest release](https://github.com/SSuperJEB/TwinPlay/releases/latest) and
   download **twinplay-1.4.4.zip** under Assets. Don't pick the source-code zip.
2. Unzip it into a folder you can keep. The folder you select must directly contain
   `manifest.json`; don't delete or move it after installing.
3. Open `edge://extensions` in Edge or `chrome://extensions` in Chrome.
4. Turn on **Developer mode**, choose **Load unpacked**, and select that folder.
5. Pin TwinPlay from the extensions menu and click its icon to open the control window.

To update later, close TwinPlay, replace the extracted files with the new release, press
**Reload** on its extensions-page card, reload your video tabs, and reopen TwinPlay.

## Let's watch something

Here's an example with a movie and a reaction:

1. Open both videos in browser tabs and press play on each once. In TwinPlay, click
   **Find videos**, then pick the movie in one card and the reaction in the other.
   Find videos refreshes the list; it doesn't pick the videos for you. If a tab gets lost,
   open and play it again, then click Find videos.
2. Click **Tap to sync**. Each video plays in turn: tap when you hear the same line of
   dialogue in each. TwinPlay lines them up and locks them.
3. Press **Space** or the big play button to play or pause them together. Adjust each
   card's volume, or use **Swap volume** to change which one is louder.

If the reaction has an on-screen timer, another option is to enter a matching time in
each card's **Jump to** box, press Enter, and click **Lock sync**. Or drag a timeline
bar to line them up. The small **−0.1 / +0.1** buttons can fine-tune a video; if the
reaction pauses or cuts, you may need to line it up again.

### Want the pictures inside TwinPlay?

For files, choose **Open file** on a card. Direct video links can play inside TwinPlay
when the browser and the host allow it. Regular website videos stay in their tabs, but
you can choose **Show here + sound wave** and share that video's tab to see a live view.
In the browser's sharing dialog, choose the correct tab and enable tab audio for the wave.
Repeat for another tab if you want both views.

Sharing is **optional** for syncing. Browsers show their own sharing bar, which TwinPlay
can't hide. The view crops to the player when it can; otherwise it shows the whole tab.
Protected video may not appear in the shared view. **Stop sharing** ends the live view
but keeps the wave collected so far until you close TwinPlay or change the video.

Choose **Layout** above the views for side by side, stacked, or **Overlay**. In Overlay,
drag the small picture to move it, drag its corner to resize it, and use **Swap** to switch
the background and small picture. **Reset layout** puts the views back. The separate
**Side by side** button at the top arranges selected browser tabs in their own windows.
**Full screen** expands TwinPlay; press **Esc** to exit.

### The timeline and sound wave

Each video gets a timeline lane. Drag a bar until matching moments line up; the line marked "now"
shows now. The sound wave is a rough picture of loudness, not a pre-made map of the whole
video: it builds only as you play. Files played inside TwinPlay draw it automatically;
website videos need tab sharing and audio. It stays in memory and isn't uploaded.

Use **2 minutes** or **20 seconds** to zoom in. Choose **Full**, **Compact**, or **Hidden**
in the timeline header depending on how much room you want. Hidden keeps the header so
you can bring it back; TwinPlay remembers your choice.

### Other useful controls

- **+ Add video** adds a card and unlocks sync; **Remove** removes a card and unlocks it.
- **Lock sync** remembers where the videos are relative to one another; **Unlock** pauses
  and releases them.
- **−10 / +10** skip all locked videos by 10 seconds. Each card also has its own controls.
- **Recent watches** can save a locked session so you can **Resume** it later. Reopen local
  files first; TwinPlay doesn't keep file access. **Clear all** removes the saved watches.
- **How it works** opens the in-app guide, including an explanation of the buttons.
- **Theme** switches between Dark, Dim, and Light and remembers your choice.

| Default key | What it does |
|---|---|
| Space | Play or pause all locked videos |
| ← / → | Skip back / forward 10 seconds |
| [ / ] | Nudge the last touched card by 0.1 seconds |
| V | Swap volume |
| T | Tap during Tap to sync |
| Ctrl+Shift+9 or the media play/pause key | Play or pause from any app |

Use **Change shortcuts** at the bottom of TwinPlay to customize the in-app keys. The global
shortcut can be changed in the browser's extension shortcut settings.

## Something not working?

- **A video isn't listed:** play it in its own tab first, then click **Find videos**. Some
  sites or players may not expose controls TwinPlay can use.
- **Nothing appears in the live view or wave:** share the right tab with tab audio on, and
  make sure it isn't muted. Some sites or protected video may prevent a usable view or sound.
- **The wave is empty:** it only draws while audio plays. Wait for a loud moment, or use
  **Tap to sync** or the card controls instead.
- **The videos drift or don't line up:** try matching a clear line or timer, adjust
  **−0.1 / +0.1**, and line them up again after a reaction pauses or skips.
- **The browser can't play a file:** try a format it supports or use VLC. For VLC, enable its
  Web interface in VLC's advanced preferences, set its Lua HTTP password, restart VLC, enter
  the password under **VLC** in TwinPlay, then click **Find videos**.
- **The extension still looks old:** close TwinPlay, reload its card on the extensions page,
  reload the video tabs, and open it again.

Timing depends on the player, and some sources offer fewer controls. The release zip does
not include the optional Windows-app helper from the source repository.

## Privacy and license

TwinPlay uses browser permissions to find and control videos in open tabs. Recent watches,
layout and settings are stored locally; shared tab audio and pictures are used live, not
uploaded or saved. See the [privacy policy](store/privacy-policy.md) for details.

The project is licensed under the [MIT License](LICENSE).
