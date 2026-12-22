import { readFileSync } from "node:fs";
import { buildSchema, validate, parse } from "graphql";
import { historyQuery } from "../core/github.ts";
import assert from "node:assert/strict";
const source = process.argv[2]
  ? readFileSync(process.argv[2], "utf-8")
  : await (
      await fetch(
        "https://raw.githubusercontent.com/octokit/graphql-schema/master/schema.graphql",
      )
    ).text();
const schema = buildSchema(source, { assumeValidSDL: true });
const threads = readFileSync("core/github.ts", "utf8").match(
  /"(query\(\$owner:String![^"]+)"/,
)[1];
for (const q of [historyQuery, threads])
  assert.deepEqual(
    validate(schema, parse(q)).map((e) => e.message),
    [],
  );
console.log("Two GraphQL operations validated.");
