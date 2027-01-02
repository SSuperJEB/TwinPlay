# TwinPlay privacy policy

Last updated: 2 January 2027

TwinPlay is a browser extension that plays, pauses and seeks two or more videos together.
TwinPlay has no server, accounts, analytics or advertising. It does not send the video
information it reads to its developer, or sell it. Connections to other services are
described below.

## What TwinPlay reads

- **Web pages in your open tabs**, to find videos when you open TwinPlay or click
  **Find videos**: the tab's title and address, and each video's position, length, volume
  and place on the page. TwinPlay then sends play, pause, seek and volume commands to the
  videos you choose. In those tabs it also listens for your TwinPlay shortcut keys while
  videos are locked together. It does not record what you type.
- **Video files you open.** They are played on your computer and are not uploaded.
- **Audio, for the sound wave.** For files and links played inside TwinPlay this is
  automatic. For a website, only after you choose to share that tab in the browser's own
  dialog; the shared picture and sound are shown and measured live. Neither is recorded,
  saved or sent anywhere. Sharing ends when you stop it or close TwinPlay.

## What TwinPlay saves on your device

Kept in the browser's local extension storage, which is not synced:

- Up to eight recent unpinned watches, plus up to 20 watches with saved sync presets: page or
  video addresses, file names and sizes, watch names, positions, timing offsets, volume levels,
  and any bookmark names and positions you save
- Your video layout, timeline display, theme, accent colour, background settings, reduced-size copies of any background picture, cutout or surprise-mode targets you choose (never uploaded), shortcut keys, your mini game best score, and whether you have closed the first-run guide
- The VLC web password, only if you enter one (stored unencrypted)

## Network connections

- A direct video link you paste is loaded from the site that hosts it. Resuming a saved
  website watch may open its address in a normal tab. Those sites see the request or visit
  under their own privacy policies.
- TwinPlay connects to VLC's web interface on your own computer (`127.0.0.1:8080`) to see
  whether VLC is available, and sends your VLC password only there.
- If you open the optional surprise, the browser requests an image from Tenor. Clicking
  the surprise opens a YouTube video in a separate window. Those services receive the
  request or visit under their own privacy policies.

## Support report

The optional Support report displays a local, manually generated snapshot without video
titles, addresses, file names, passwords or watch history. It is not sent automatically.

## Deleting your data

Use **Delete** or **Clear all** under Recent watches. Removing the extension deletes
everything it saved.

## Changes and contact

Changes to this policy will be posted on this page with a new date.
Questions: [open an issue on GitHub](https://github.com/SSuperJEB/TwinPlay/issues).
