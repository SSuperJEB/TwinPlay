# Store listing (Chrome Web Store / Microsoft Edge Add-ons)

## Name
TwinPlay - sync videos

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
- Pick up where you left off, save sync presets and bookmark moments
- Adjust theme brightness and generate an optional local troubleshooting report

Good to know
- Websites play in their own tabs. TwinPlay controls them but does not embed or download them.
- The sound wave is drawn only for parts you have played. Sharing a website's tab is optional
  (sync works without it) and needed only for its live view or sound wave. The browser shows
  its own sharing bar for each shared tab. TwinPlay crops the live view to the player when it
  can determine its position; otherwise it shows the whole shared tab.
- Protected (DRM) services stay in their own tab and may not allow a sound wave. Some sites
  may not work, or may stop working when they change their players.
- VLC needs its web interface turned on; no sound wave or picture is shown for it.
- Video and sound-wave data aren't recorded or uploaded by TwinPlay. No account, ads or tracking.
  The optional surprise uses Tenor and YouTube; see the privacy policy.

## Screenshots (1280 x 800, in `screenshots/`)
Use `store-current.png` for the current interface. The other images below use generated test
footage but show an earlier build; do not submit them without replacing or reviewing them.

1. `1-synced.png`: Two videos playing in sync inside TwinPlay
2. `2-guide.png`: Three steps to get started
3. `3-timeline.png`: Line videos up on the timeline
4. `4-shortcuts.png`: Choose your own shortcut keys
5. `5-overlay.png`: Overlay one view on another

Store icon: `../assets/icons/icon128.png`.

## Privacy tab answers

**Single purpose**
Play, pause and seek two or more videos in sync.

**scripting**
Runs TwinPlay's own packaged functions in tabs to find video elements, control playback and
volume, and listen for the sync shortcut keys in the linked video tabs.

**storage**
Saves recent watches, presets, bookmarks, video layout, timeline view, brightness, background
settings, an optional background picture and cutout, shortcut keys, first-run guide state and the optional VLC password on the device.

**Host permission (`<all_urls>`)**
Users pick videos on any website, so TwinPlay cannot list sites in advance. It needs access to
find and control videos in the user's open tabs (including embedded players), to load direct
video links the user pastes, and to reach VLC on the user's own computer. Page data is used
only on the device.

**Remote code**
No. All code is in the package.

**Data use**
Tab titles and addresses and video details are processed locally, and saved watches stay in
local storage. Direct video hosts, Tenor and YouTube receive requests when their respective
features are used. Read each question on
the store's form and answer from `privacy-policy.md`; tick the certifications that data is not
sold, not used for unrelated purposes and not used for creditworthiness.

**Privacy policy URL**
https://github.com/SSuperJEB/TwinPlay/blob/main/docs/privacy-policy.md

## Notes for reviewers
1. Open TwinPlay from the toolbar. It opens in its own window.
2. On each of the two cards click **Open file** and choose any MP4 or WebM video (the same
   file twice works).
3. Click **Lock sync**, then the large play button.
To test tabs: play a video on any web page, click **Find videos** and choose it on a card.
Tab sharing is optional and starts only from **Show here + sound wave**. No account is needed.

## Submission checklist (do not submit until reviewed)

1. Register with the [Chrome Web Store](https://developer.chrome.com/docs/webstore/register/)
   (one-time registration fee; check the current amount during signup) and/or
   [Microsoft Edge Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account)
   (no Edge program registration fee). Complete any account verification.
2. Choose a support/contact email you can monitor and verify it where required. Do not put
   someone else's email in the listing.
3. Use the public privacy policy URL above. Review the permission explanations and privacy
   answers above against the actual package and each store's current questions.
4. Review `store-current.png` and any other screenshots before upload. Chrome requires at
   least one; Edge accepts up to six.
5. Upload `dist/twinplay-1.6.3-store.zip` in the
   [Chrome dashboard](https://chrome.google.com/webstore/devconsole) and/or
   [Edge Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/public/login).
   Complete the listing, support details, privacy forms and reviewer notes, then review
   everything yourself before choosing whether to submit.
