// A fresh tab prevents interference with unfinished work in other windows.
async function transfer(data) {
  const tab = await chrome.tabs.create({
    url: "https://riwaqelibrary.ae/",
    active: false,
  });
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const state = await chrome.tabs.get(tab.id);
    if (state.status !== "complete") continue;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [data],
      func: (json) => {
        if (location.origin !== "https://riwaqelibrary.ae") return false;
        const button = document.querySelector("#transfer");
        if (!button || document.querySelector("dialog[open]")) return false;
        button.click();
        const input = document.querySelector("input#import[type=file]");
        if (!input) return false;
        const list = new DataTransfer();
        list.items.add(
          new File([json], "RIWAQ.json", { type: "application/json" }),
        );
        input.files = list.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      },
    });
    if (result) {
      await chrome.tabs.update(tab.id, { active: true });
      return true;
    }
  }
  return false;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (
    sender.url !== chrome.runtime.getURL("popup.html") ||
    typeof message?.data !== "string" ||
    message.data.length > 200000
  )
    return false;
  transfer(message.data).then(reply, () => reply(false));
  return true;
});
