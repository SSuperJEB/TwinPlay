# Store listing (Chrome Web Store / Microsoft Edge Add-ons)

## Name
TwinPlay

## Summary (132 characters max; also the manifest description)
Line up two or more videos from tabs, files or VLC, then play, pause and seek them together.

## Category
Chrome: Entertainment. Edge: Entertainment.

## Description
Watching a reaction video alongside the thing being reacted to? TwinPlay lines them up and
keeps them together, so one key plays, pauses and skips both.

- Add videos from open tabs, files on your computer, direct video links or VLC
- Line them up with Tap to sync, or drag the bars on a timeline
- Files and direct links play right inside TwinPlay
- See a sound wave build as a video plays, to help match the moment, with plain notes when
  there's nothing to show and what to try
- Optionally share a website's tab to see a live view of it next to your other video
- Drag views to rearrange or resize them, choose side-by-side, stacked or overlay layouts,
  or go full screen
- Swap which video is loud with one key, and choose your own shortcuts
- Pick up where you left off from Recent watches

Good to know
- Websites play in their own tabs. TwinPlay controls them but does not embed or download them.
- The sound wave is drawn only for parts you have played. Sharing a website's tab is optional
  (sync works without it) and needed only for its live view or sound wave. The browser shows
  its own sharing bar for each shared tab. TwinPlay crops the live view to the player when it
  can determine its position; otherwise it shows the whole shared tab.
- Protected (DRM) services stay in their own tab and may not allow a sound wave. Some sites
  may not work, or may stop working when they change their players.
- VLC needs its web interface turned on; no sound wave or picture is shown for it.
- Nothing is recorded or uploaded. No account, ads or tracking.

## Screenshots (1280 x 800, in `screenshots/`)
1. `1-synced.png`: Two videos playing in sync inside TwinPlay
2. `2-guide.png`: Three steps to get started
3. `3-timeline.png`: Line videos up on the timeline
4. `4-shortcuts.png`: Choose your own shortcut keys
5. `5-overlay.png`: Overlay one view on another

Store icon: `../icons/icon128.png`.

## Privacy tab answers

**Single purpose**
Play, pause and seek two or more videos in sync.

**scripting**
Runs TwinPlay's own packaged functions in tabs to find video elements, control playback and
volume, and listen for the sync shortcut keys in the linked video tabs.

**storage**
Saves recent watches, video layout, shortcut keys, first-run guide state and the optional VLC
password on the device.

**Host permission (`<all_urls>`)**
Users pick videos on any website, so TwinPlay cannot list sites in advance. It needs access to
find and control videos in the user's open tabs (including embedded players), to load direct
video links the user pastes, and to reach VLC on the user's own computer. Page data is used
only on the device.

**Remote code**
No. All code is in the package.

**Data use**
TwinPlay does not transmit user data off the device. Tab titles and addresses and video
details are processed locally, and saved watches stay in local storage. Read each question on
the store's form and answer from `privacy-policy.md`; tick the certifications that data is not
sold, not used for unrelated purposes and not used for creditworthiness.

**Privacy policy URL**
[PUBLISH `privacy-policy.md` AT A PUBLIC URL AND PUT IT HERE]

## Notes for reviewers
1. Open TwinPlay from the toolbar. It opens in its own window.
2. On each of the two cards click **Open file** and choose any MP4 or WebM video (the same
   file twice works).
3. Click **Lock sync**, then the large play button.
To test tabs: play a video on any web page, click **Find videos** and choose it on a card.
Tab sharing is optional and starts only from **Show here + sound wave**. No account is needed.
