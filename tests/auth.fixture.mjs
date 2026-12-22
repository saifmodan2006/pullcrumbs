import { Server } from "node:http";
const real = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (
    url === "https://github.com/login/oauth/access_token" &&
    !opts.body.get("code_verifier")
  )
    throw Error("Verifier missing");
  if (url === "https://github.com/login/oauth/access_token")
    return Response.json({ access_token: "test-only", scope: "" });
  if (url === "https://api.github.com/user")
    return Response.json({ login: "dev", id: 1 });
  return real(url, opts);
};
const listen = Server.prototype.listen;
Server.prototype.listen = function (...args) {
  this.once("listening", () => process.send({ port: this.address().port }));
  return listen.apply(this, args);
};
await import("../server.ts");
