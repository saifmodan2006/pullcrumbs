const v = require("vscode");
exports.activate = (context) => {
  const change = new v.EventEmitter();
  const provider = {
    onDidChangeTreeData: change.event,
    getTreeItem: (i) => i,
    async getChildren() {
      const config = v.workspace.getConfiguration("pullcrumbs"),
        user = config.get("user");
      if (!/^[a-z0-9-]{1,39}$/i.test(user || ""))
        return [new v.TreeItem("Set pullcrumbs.user in Settings")];
      try {
        const origin = new URL(config.get("origin"));
        if (
          origin.protocol !== "https:" &&
          !(
            origin.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(origin.hostname)
          )
        )
          throw Error("Use HTTPS or localhost.");
        function row(title, path) {
          const item = new v.TreeItem(title);
          item.command = {
            command: "vscode.open",
            title: "Open",
            arguments: [v.Uri.parse(origin.origin + "/w/" + user + "/" + path)],
          };
          return item;
        }
        const links = [
          row("Today", "Today"),
          row("Forgotten PRs", "Recovery"),
          row("Failed checks", "Today?signal=failed"),
          row("Repository history", "Repositories"),
          row("Reviews", "Reviews"),
          row("Issues", "Issues"),
        ];
        const r = await fetch(
          origin.origin + "/api/search?mode=open&user=" + user,
        );
        if (!r.ok) throw Error("GitHub unavailable. Retry later.");
        const data = await r.json();
        for (const i of data.items) {
          if (!/^[\w-]+\/[\w.-]+$/.test(i.repo) || !Number.isSafeInteger(i.n))
            continue;
          const item = new v.TreeItem(i.title);
          item.description = i.repo + " #" + i.n;
          item.contextValue = "pull";
          item.command = {
            command: "vscode.open",
            title: "Open",
            arguments: [
              v.Uri.parse("https://github.com/" + i.repo + "/pull/" + i.n),
            ],
          };
          item.checkout = "gh pr checkout " + i.n + " --repo " + i.repo;
          links.push(item);
        }
        if (data.next)
          links.push(row("More on PullCrumbs", "Pull%20requests?state=Open"));
        return links;
      } catch (e) {
        return [new v.TreeItem("Check the local server. " + e.message)];
      }
    },
  };
  context.subscriptions.push(
    change,
    v.window.registerTreeDataProvider("pullcrumbs.today", provider),
    v.commands.registerCommand("pullcrumbs.refresh", () => change.fire()),
    v.commands.registerCommand(
      "pullcrumbs.copy",
      (item) => item?.checkout && v.env.clipboard.writeText(item.checkout),
    ),
    v.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("pullcrumbs")) change.fire();
    }),
  );
};
