const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "../../../..");
const fontOrigin = /next\/font\/google|fonts\.(?:googleapis|gstatic)\.com/;
const familyLicenses = {
  fredoka: "OFL-Fredoka.txt",
  rowdies: "OFL-Rowdies.txt",
  lilita: "OFL-LilitaOne.txt",
};

function readCode(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.name === "__tests__") return [];
    if (entry.isDirectory()) return readCode(file);
    return /\.(?:tsx?|css)$/.test(file) ? [file] : [];
  });
}

for (const [app, expectedFiles] of [["web", 14], ["landing", 12]]) {
  test(`${app} loads only vendored, licensed WOFF2 fonts`, () => {
    const appPath = path.join(root, "apps", app);
    const source = path.join(appPath, "src");
    for (const file of readCode(source)) {
      assert.doesNotMatch(fs.readFileSync(file, "utf8"), fontOrigin, path.relative(root, file));
    }

    const css = fs.readFileSync(path.join(source, "app/local-fonts.css"), "utf8");
    const faces = new Set([...css.matchAll(/url\(\/fonts\/([a-z0-9.-]+\.woff2)\)/g)].map(([, asset]) => asset));
    assert.equal(faces.size, expectedFiles);
    for (const asset of faces) {
      const directory = path.join(appPath, "public/fonts");
      const bytes = fs.readFileSync(path.join(directory, asset));
      assert.equal(bytes.toString("ascii", 0, 4), "wOF2", asset);
      assert.equal(bytes.readUInt32BE(8), bytes.length, asset);
      const license = fs.readFileSync(path.join(directory, familyLicenses[asset.split("-")[0]]), "utf8");
      assert.match(license, /^Copyright/);
      assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);

      if (app === "landing") {
        const shared = fs.readFileSync(path.join(root, "apps/web/public/fonts", asset));
        assert.deepEqual(bytes, shared, asset);
      }
    }
  });
}
