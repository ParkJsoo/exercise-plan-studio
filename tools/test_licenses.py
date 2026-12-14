"""License checks use local fixture trees. No registry access or rebuild."""
import json

import pytest

from tools import check_licenses as audit


def test_inventory_change_is_not_automatically_accepted(tmp_path, monkeypatch):
    baseline = tmp_path / "review.tsv"
    baseline.write_text("npm\tdemo\t1\tMIT\n")
    monkeypatch.setattr(audit, "BASELINE", baseline)
    monkeypatch.setattr(audit, "inventory", lambda: [("npm", "demo", "2", "MIT")])
    monkeypatch.setattr("sys.argv", ["check_licenses.py"])
    with pytest.raises(SystemExit, match="License review required"):
        audit.main()
    assert baseline.read_text() == "npm\tdemo\t1\tMIT\n"


def test_missing_optional_lock_entry_is_reviewed(tmp_path, monkeypatch):
    monkeypatch.setattr(audit, "WEB", tmp_path)
    root = {"dependencies": {}, "devDependencies": {}}
    dep = {"version": "1", "license": "MIT", "optional": True, "dev": True, "integrity": "hash"}
    lock = {"packages": {"": root, "node_modules/demo": dep}}
    entry = tmp_path / "node_modules/demo/package.json"
    notices = "## demo - 1 (MIT)"
    with pytest.raises(ValueError, match="Missing bundled"):
        list(audit.frontend(root, lock, notices))
    entry.parent.mkdir(parents=True)
    entry.write_text(json.dumps({**dep, "name": "demo"}))
    assert list(audit.frontend(root, lock, notices))[0][5] == "web"
    with pytest.raises(ValueError, match="Unrecognized Vite"):
        list(audit.frontend(root, lock, notices + "\n## unknown - 1 (MIT)"))
    entry.write_text(json.dumps({**dep, "name": "demo", "license": "unknown"}))
    with pytest.raises(ValueError, match="Check npm installation"):
        list(audit.frontend(root, lock, notices))


def test_production_catches_missing_notices_and_changed_fonts(tmp_path):
    def write(name, text):
        file = tmp_path / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)
        return file

    write("node_modules/pako/lib/zlib/inflate.js", "// (C) ZLIB\nvar utils")
    write("src/studio/fonts/OFL.txt", "OFL-1")
    write("src/studio/fonts/Pretendard-LICENSE.txt", "OFL-2")
    for name in ("Pretendard-Regular.ttf", "Pretendard-Bold.ttf"):
        write("src/studio/fonts/" + name, name)
        write("dist/assets/" + name, name)
    write("dist/licenses/dependencies.md", "Vite")
    for index in range(15):
        write(f"node_modules/@pdf-lib/standard-fonts/es/{index}.compressed.json", json.dumps(f"payload-{index}"))
    write("dist/assets/pdf.js", "app")
    for base in ("public", "dist"):
        write(base + "/licenses/pdf-components.txt", "OFL-1 OFL-2")
    with pytest.raises(ValueError, match="pako zlib"):
        audit.production(tmp_path)
    for base in ("public", "dist"):
        write(base + "/licenses/pdf-components.txt", "OFL-1 OFL-2 // (C) ZLIB")
    assert audit.production(tmp_path) == "Vite"
    write("dist/other/chunk.js", "const metric = 'payload-14'")
    with pytest.raises(ValueError, match="Unexpected standard font data"):
        audit.production(tmp_path)
    write("dist/other/chunk.js", "app")
    copied = write("dist/public/Helvetica.compressed.json", json.dumps("payload-6"))
    with pytest.raises(ValueError, match="Unexpected standard font data"):
        audit.production(tmp_path)
    copied.unlink()
    write("dist/licenses/dependencies.md", "## @pdf-lib/standard-fonts - 1.0.0 (MIT)")
    with pytest.raises(ValueError, match="standard font dependency"):
        audit.production(tmp_path)
    write("dist/licenses/dependencies.md", "Vite")
    for suffix in (".TTF", ".otc"):
        extra = write("dist/fonts/extra" + suffix, "unreviewed")
        with pytest.raises(ValueError, match="font files"):
            audit.production(tmp_path)
        extra.unlink()
    write("dist/assets/Pretendard-Regular.ttf", "different")
    with pytest.raises(ValueError, match="font files"):
        audit.production(tmp_path)
    write("dist/licenses/pdf-components.txt", "changed")
    with pytest.raises(ValueError, match="Stale notice"):
        audit.production(tmp_path)


def test_native_license_expression_and_scope_are_preserved():
    component = {"name": "example", "version": "1.1", "scope": "excluded",
                 "licenses": [{"expression": "(MIT OR Apache-2.0) AND Unicode-DFS-2016"}],
                 "hashes": [{"alg": "SHA-256", "content": "a" * 64}]}
    bom = {"bomFormat": "CycloneDX", "components": [component]}
    assert list(audit.cargo_components(bom)) == [
        ("cargo", "example", "1.1", "(MIT OR Apache-2.0) AND Unicode-DFS-2016",
         "transitive", "excluded", "a" * 64)]
    component["licenses"] = []
    with pytest.raises(ValueError, match="Review native"):
        list(audit.cargo_components(bom))
