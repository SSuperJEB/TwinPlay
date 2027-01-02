const PANEL = chrome.runtime.getURL('src/ui/panel.html');

chrome.action.onClicked.addListener(async () => {
  const [open] = await chrome.tabs.query({ url: PANEL });
  if (open) {
    await chrome.windows.update(open.windowId, { focused: true });
  } else {
    await chrome.windows.create({ url: PANEL, type: 'popup', width: 1000, height: 960 });
  }
});

chrome.commands.onCommand.addListener(() => {
  chrome.runtime.sendMessage({ twinplay: 'toggle' }).catch(() => {});
});
