"""Compare a clean install and production build with the reviewed inventory."""
import argparse
import difflib
import hashlib
import json
import re
import sys
import tomllib
from importlib import metadata
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "third-party/inventory.tsv"
WEB = ROOT / "frontend"
SERVER_ROOTS = {"fastapi", "httpx", "pydantic", "uvicorn"}
TEST_ROOTS = {"pytest", "packaging"}
FONT_EXTENSIONS = {".ttf", ".woff", ".woff2", ".otf", ".ttc", ".otc", ".eot"}


def digest(text):
    return hashlib.sha256(text.replace("\r\n", "\n").encode()).hexdigest()


def checked(condition, message):
    if not condition:
        raise ValueError(message)


def cargo_components(bom):
    checked(bom["bomFormat"] == "CycloneDX" and bom["components"], "Missing native component list")
    for component in sorted(bom["components"], key=lambda c: (c["name"], c["version"])):
        licenses = component["licenses"]
        hashes = [h["content"] for h in component["hashes"] if h["alg"] == "SHA-256"]
        checked(len(licenses) == len(hashes) == 1 and licenses[0].get("expression"),
                f"Review native package: {component['name']}")
        yield ("cargo", component["name"], component["version"], licenses[0]["expression"],
               "transitive", component["scope"], hashes[0])


def nested_notices():
    core = metadata.distribution("pydantic-core")
    boms = [f for f in core.files if ".dist-info/sboms/" in str(f)]
    checked(len(boms) == 1, "Review pydantic-core SBOMs")
    yield from cargo_components(json.loads(boms[0].read_text(encoding="utf8")))
    cert = metadata.distribution("certifi").locate_file("certifi/cacert.pem")
    yield ("data", "certifi/cacert.pem", "-", "MPL-2.0", "transitive", "server",
           hashlib.sha256(cert.read_bytes()).hexdigest())

    # Playwright's compiled JS and WebP codec carry separate notices.
    modules = WEB / "node_modules"
    for package in ("playwright", "playwright-core", "vite", "typescript"):
        package_dir = modules / package
        files = [f for f in package_dir.iterdir()
                 if f.is_file() and re.match(r"^(license|notice|thirdpartynotice)", f.name, re.I)]
        files.extend((package_dir / "lib").rglob("*.LICENSE"))
        for file in sorted(files):
            yield ("notice", file.relative_to(modules).as_posix(), "-", "-", "-", "dev", digest(file.read_text()))


def backend(lock):
    packages = {}
    for line in lock.splitlines():
        name, version = line.split("==")
        key = canonicalize_name(name)
        dist = metadata.distribution(name)
        checked(key not in packages and dist.version == version, f"Check installation: {line}")
        packages[key] = dist

    def closure(roots):
        seen = set()
        pending = list(roots)
        while pending:
            name = pending.pop()
            if name in seen:
                continue
            seen.add(name)
            for item in packages[name].requires or ():
                req = Requirement(item)
                if req.marker is None or req.marker.evaluate():
                    pending.append(canonicalize_name(req.name))
        return seen

    runtime = closure(SERVER_ROOTS)
    checked(runtime | closure(TEST_ROOTS) == set(packages), "Review backend dependency roots")
    for name, dist in sorted(packages.items()):
        license_id = dist.metadata.get("License-Expression") or dist.metadata.get("License")
        files = sorted(f for f in dist.files if ".dist-info/licenses/" in str(f))
        checked(license_id and files, f"Missing package license: {name}")
        scope = "server" if name in runtime else "test"
        relation = "direct" if name in SERVER_ROOTS | TEST_ROOTS else "transitive"
        notices = "\n".join(f.name + "\n" + f.read_text(encoding="utf8") for f in files)
        yield ("pypi", name, dist.version, license_id, relation, scope, digest(notices))


def frontend(manifest, lock, notices):
    packages = lock["packages"]
    for section in ("dependencies", "devDependencies"):
        checked(manifest[section] == packages[""][section], f"Stale npm lock: {section}")
    direct = manifest["dependencies"] | manifest["devDependencies"]
    bundled = set(re.findall(r"^## (.+?) - (\S+) \((.+)\)$", notices, re.M))
    checked(bundled, "Missing Vite license inventory")
    for path, dep in sorted(packages.items()):
        if not path:
            continue
        name = path.split("node_modules/")[-1]
        version, license_id = dep["version"], dep["license"]
        copy = WEB / path / "package.json"
        if copy.exists():
            actual = json.loads(copy.read_text())
            checked((actual["name"], actual["version"], actual["license"]) ==
                    (name, version, license_id), f"Check npm installation: {path}")
        else:
            checked(dep.get("optional"), f"Missing npm package: {path}")
        relation = "direct" if path == f"node_modules/{name}" and name in direct else "transitive"
        identity = (name, version, license_id)
        scope = "dev" if dep.get("dev") else "unbundled"
        if identity in bundled:
            checked(copy.exists(), f"Missing bundled package: {path}")
            scope = "web"
            bundled.remove(identity)
        yield ("npm", path.removeprefix("node_modules/"), version, license_id, relation, scope, dep["integrity"])
    checked(not bundled, f"Unrecognized Vite licenses: {bundled}")


def font_files(root):
    return sorted(f for f in root.rglob("*") if f.is_file() and f.suffix.lower() in FONT_EXTENSIONS)


def production(web):
    out = web / "dist"
    fonts = web / "src/studio/fonts"
    notices = (out / "licenses/dependencies.md").read_text()
    pdf = (out / "licenses/pdf-components.txt").read_text()
    checked(pdf == (web / "public/licenses/pdf-components.txt").read_text(), "Stale notice: pdf-components.txt")
    zlib = (web / "node_modules/pako/lib/zlib/inflate.js").read_text()
    header = zlib[zlib.index("// (C)"):zlib.index("var utils")].strip()
    checked(header in pdf, "Missing pako zlib license")
    for file in ("OFL.txt", "Pretendard-LICENSE.txt"):
        checked((fonts / file).read_text().strip() in pdf, f"Missing {file}")
    # The production app only embeds TTFs. Check the installed package's
    # actual payloads too, in case the bundler omits an entry from its notices.
    checked("@pdf-lib/standard-fonts" not in notices, "Review standard font dependency")
    standard = web / "node_modules/@pdf-lib/standard-fonts/es"
    payloads = [json.loads(file.read_text()) for file in standard.glob("*.compressed.json")]
    checked(len(payloads) == 15 and all(isinstance(data, str) and data for data in payloads),
            "Review standard font package layout")
    checked(any(out.rglob("*.js")), "Missing production scripts")
    signatures = [data.encode() for data in payloads]
    for asset in out.rglob("*"):
        if asset.is_file():
            content = asset.read_bytes()
            checked(not any(data in content for data in signatures), f"Unexpected standard font data: {asset.name}")
    embedded = sorted(hashlib.sha256(f.read_bytes()).digest() for f in font_files(out))
    expected = sorted(hashlib.sha256(f.read_bytes()).digest() for f in fonts.glob("Pretendard-*.ttf"))
    checked(len(expected) == 2 and embedded == expected, "Review deployed font files")
    return notices


def inventory():
    project = tomllib.loads((ROOT / "pyproject.toml").read_text())
    checked(not any(key in project["project"] for key in ("dependencies", "optional-dependencies", "dynamic"))
            and "dependency-groups" not in project and "build-system" not in project,
            "Review new pyproject dependency sources")
    lock = (ROOT / "requirements.lock").read_text()
    notices = production(WEB)
    yield ("ecosystem", "package", "version", "license", "relation", "scope", "integrity-or-sha256")
    manifest = json.loads((WEB / "package.json").read_text())
    checked(not ({"optionalDependencies", "peerDependencies", "workspaces", "overrides"} & manifest.keys()),
            "Review npm dependency sources")
    npm_lock = (WEB / "package-lock.json").read_text()
    yield from frontend(manifest, json.loads(npm_lock), notices)
    yield from backend(lock)
    yield from nested_notices()
    yield ("lock", "package-lock.json", "-", "-", "-", "npm", digest(npm_lock))
    yield ("lock", "requirements.lock", "-", "-", "-", "pypi", digest(lock))
    for file in sorted((WEB / "dist/licenses").iterdir()):
        yield ("notice", file.name, "-", "-", "-", "web", digest(file.read_text()))
    for file in font_files(WEB / "src/studio/fonts"):
        checked(file.name in {"D2Coding.ttf", "D2CodingBold.ttf", "Pretendard-Regular.ttf", "Pretendard-Bold.ttf"},
                f"Review source font license: {file.name}")
        yield ("font", file.name, "-", "OFL-1.1", "direct", "source", hashlib.sha256(file.read_bytes()).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--show", action="store_true", help="Print a candidate inventory without accepting it")
    args = parser.parse_args()
    try:
        current = ["\t".join(row) + "\n" for row in inventory()]
        if args.show:
            sys.stdout.writelines(current)
            return 0
        previous = BASELINE.read_text().splitlines(keepends=True)
        if previous != current:
            sys.stderr.writelines(difflib.unified_diff(previous, current, "reviewed", "installed"))
            sys.exit("License review required. Review upstream terms and notices before updating the inventory.")
        print("Installed packages and production notices match the reviewed inventory.")
    except (ValueError, KeyError, OSError, metadata.PackageNotFoundError) as error:
        sys.exit(f"License check failed: {error}")


if __name__ == "__main__":
    sys.exit(main())
