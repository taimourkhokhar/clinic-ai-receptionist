"""Makes deploy/half-past-dental.zip, the one file you upload to AWS CloudShell. It never holds a key.

    python deploy/build.py
"""
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent
WHEELS = ["--platform", "manylinux_2_28_x86_64", "--platform", "manylinux2014_x86_64", "--python-version", "3.13",
          "--implementation", "cp", "--only-binary", ":all:"]
SKIP = {"__pycache__", "tests", "test"}


def pack(target: Path, folders: list[tuple[Path, str]]) -> None:
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for folder, name in folders:
            for file in sorted(folder.rglob("*")):
                inside = file.relative_to(folder)
                if file.is_file() and not SKIP & set(inside.parts) and file.suffix not in {".pyc", ".pyi"}:
                    entry = zipfile.ZipInfo(str(Path(name, inside).as_posix()).lstrip("./"), (2026, 1, 1, 0, 0, 0))
                    entry.compress_type, entry.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
                    archive.writestr(entry, file.read_bytes())


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    libraries, bundle = Path(folder, "libraries"), Path(folder, "bundle")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check", "-r",
                    str(HERE / "requirements.txt"), "-t", str(libraries), *WHEELS], check=True)
    shutil.copy(HERE / "handler.py", libraries / "handler.py")
    size = sum(f.stat().st_size for f in libraries.rglob("*") if f.is_file()) / 1e6
    bundle.mkdir()
    pack(bundle / "app.zip", [(libraries, "."), (ROOT / "app", "app"), (ROOT / "web", "web"),
                              (ROOT / "content" / "documents", "content/documents")])
    for name in ("template.yaml", "deploy.sh", "remove.sh"):
        (bundle / name).write_bytes((HERE / name).read_bytes().replace(b"\r\n", b"\n"))
    pack(HERE / "half-past-dental.zip", [(bundle, "half-past-dental")])
    names = zipfile.ZipFile(bundle / "app.zip").namelist()
    assert not [n for n in names if n.endswith(".env") or n.startswith("data/")], "a private file is in the package"
    print(f"{size:.0f} MB of libraries, app.zip {(bundle / 'app.zip').stat().st_size / 1e6:.0f} MB, {len(names)} files")
