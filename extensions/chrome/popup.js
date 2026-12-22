const field = document.querySelector("#user"),
  site = document.querySelector("#site"),
  output = document.querySelector("#output");
chrome.storage.local.get(["user", "site"]).then((s) => {
  field.value = s.user || "";
  if (s.site) site.value = s.site;
});
document.querySelector("#panel").onclick = async () => {
  const win = await chrome.windows.getCurrent();
  await chrome.sidePanel.open({ windowId: win.id });
};
function link(text, url) {
  const a = document.createElement("a");
  a.textContent = text;
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  output.append(a);
}
document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const match = tab.url?.match(
      /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)(?:\/|$)/,
    );
    if (!match) throw Error("Use the toolbar on a GitHub repository tab.");
    const repo = match[1],
      user = field.value,
      origin = new URL(site.value);
    if (
      origin.protocol !== "https:" &&
      !(
        origin.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(origin.hostname)
      )
    )
      throw Error("Use HTTPS or localhost.");
    await chrome.storage.local.set({ user, site: origin.origin });
    output.textContent = "Checking…";
    const r = await fetch(
      "https://api.github.com/search/issues?q=" +
        encodeURIComponent(
          "is:public type:pr repo:" + repo + " author:" + user,
        ) +
        "&sort=updated&per_page=20",
    );
    if (!r.ok)
      throw Error(
        "Cannot load this repository. Check GitHub limits and the username.",
      );
    const page = await r.json();
    output.textContent =
      repo +
      " · " +
      page.total_count +
      " public PRs · latest " +
      page.items.length;
    link(
      "Open workspace",
      origin.origin +
        "/w/" +
        user +
        "/Pull%20requests?q=" +
        encodeURIComponent(repo),
    );
    link("Guidelines and related issues", origin.origin + "/repo/" + repo);
    for (const i of page.items)
      link(
        (i.pull_request.merged_at ? "Merged" : i.state) +
          " · " +
          i.title +
          " · " +
          i.updated_at.slice(0, 10),
        i.html_url,
      );
  } catch (error) {
    output.textContent = error.message;
  }
};
