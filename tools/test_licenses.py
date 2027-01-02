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


def test_production_requires_scripts_notices_and_no_unreviewed_fonts(tmp_path):
    out = tmp_path / "dist"
    (out / "licenses").mkdir(parents=True)
    with pytest.raises(FileNotFoundError):
        audit.production(tmp_path)
    (out / "licenses/dependencies.md").write_text("Vite")
    with pytest.raises(ValueError, match="production scripts"):
        audit.production(tmp_path)
    (out / "app.js").write_text("app")
    with pytest.raises(ValueError, match="font files"):
        audit.production(tmp_path)
    (tmp_path / "public").mkdir()
    (out / "licenses/pdf-components.txt").write_text("notices")
    for root in (tmp_path / "public", out):
        (root / "Pretendard-Regular.ttf").write_bytes((audit.WEB / "public/Pretendard-Regular.ttf").read_bytes())
    (out / "licenses/worker.md").write_text("Worker")
    assert audit.production(tmp_path) == "Vite\nWorker"
    for file in (out / "unexpected.TTF", tmp_path / "src/unused.otc"):
        file.parent.mkdir(exist_ok=True)
        file.write_text("unreviewed")
        with pytest.raises(ValueError, match="font files"):
            audit.production(tmp_path)
        file.unlink()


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
