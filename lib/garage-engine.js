// Use the same catalog implementation as the Expo app. Only bundled source
// runs here. Every request gets independent caches and a server-only reader.
const { stripTypeScriptTypes } = require("node:module");
const { compileFunction } = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
let init;
module.exports = function engine(db, root = process.cwd()) {
  if (!init) {
    const src = fs.readFileSync(
      path.join(root, "src/lib/packages.ts"),
      "utf8",
    );
    const names = [];
    const js = stripTypeScriptTypes(src)
      .replace(/^import .*from '\.\/directus'.*$/m, "")
      .replace(
        /^export ((?:async )?(?:function|const) (\w+))/gm,
        (_, def, name) => {
          names.push(name);
          return def;
        },
      );
    init = compileFunction(js + "\nreturn {" + names.join(",") + "}", [
      "getItems",
      "require",
    ]);
  }
  return init(
    (c, q = {}) => {
      const args = new URLSearchParams({ limit: q.limit ?? -1 });
      for (const key of ["fields", "sort", "groupBy"])
        if (q[key]) args.set(key, q[key].join(","));
      if (q.filter) args.set("filter", JSON.stringify(q.filter));
      return db("GET", "items/" + c + "?" + args);
    },
    (name) => {
      if (name === "./system-copy.json")
        return require("../src/lib/system-copy.json");
      throw Error("Unsupported catalog import");
    },
  );
};
