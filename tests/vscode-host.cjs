const assert = require("node:assert/strict");
const vscode = require("vscode");
exports.run = async () => {
  const ext = vscode.extensions.getExtension("saifmodan2006.pullcrumbs");
  assert.ok(ext);
  await ext.activate();
  assert.ok(ext.isActive);
  const cmds = await vscode.commands.getCommands();
  assert.ok(
    cmds.includes("pullcrumbs.refresh") && cmds.includes("pullcrumbs.copy"),
  );
  await vscode.commands.executeCommand("pullcrumbs.refresh");
  console.log("PullCrumbs extension activation and refresh passed");
};
