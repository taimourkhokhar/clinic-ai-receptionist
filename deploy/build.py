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
SKIP = {"tests", "test"}


def pack(target: Path, folders: list[tuple[Path, str]]) -> None:
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for folder, name in folders:
            for file in sorted(folder.rglob("*")):
                inside = file.relative_to(folder)
                if file.is_file() and not SKIP & set(inside.parts) and file.suffix != ".pyi":
                    entry = zipfile.ZipInfo(str(Path(name, inside).as_posix()).lstrip("./"), (2026, 1, 1, 0, 0, 0))
                    entry.compress_type, entry.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
                    archive.writestr(entry, file.read_bytes())


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    libraries, bundle = Path(folder, "libraries"), Path(folder, "bundle")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check", "-r",
                    str(HERE / "requirements.txt"), "-t", str(libraries), *WHEELS], check=True)
    shutil.copy(HERE / "handler.py", libraries / "handler.py")
    shutil.copytree(ROOT / "app", libraries / "app", ignore=shutil.ignore_patterns("__pycache__"))
    # AWS can't save compiled files, so it would compile everything at every start. That is done here, once.
    subprocess.run(["uv", "run", "--no-project", "--python", "3.13", "python", "-m", "compileall", "-q", "-j", "0",
                    "--invalidation-mode", "unchecked-hash", "-x", r"[\\/]tests?[\\/]", str(libraries)], check=False)
    size = sum(f.stat().st_size for f in libraries.rglob("*") if f.is_file()) / 1e6
    # One script instead of many: a small AWS account answers only a few requests at the same time.
    page = Path(folder, "web")
    shutil.copytree(ROOT / "web", page, ignore=shutil.ignore_patterns("*.js", "*.css"))
    for name in ("app.js", "styles.css"):
        kind = ["--format=esm", "--target=es2022"] if name.endswith(".js") else ["--external:*.webp"]
        subprocess.run([shutil.which("npx"), "--yes", "esbuild@0.25", str(ROOT / "web" / name), "--bundle", "--minify",
                        "--log-level=warning", *kind, f"--outfile={page / name}"], check=True)
    bundle.mkdir()
    pack(bundle / "app.zip", [(libraries, "."), (page, "web"),
                              (ROOT / "content" / "documents", "content/documents")])
    for name in ("template.yaml", "deploy.sh", "remove.sh"):
        (bundle / name).write_bytes((HERE / name).read_bytes().replace(b"\r\n", b"\n"))
    pack(HERE / "half-past-dental.zip", [(bundle, "half-past-dental")])
    upload = HERE / "upload"  # the same two files, for the AWS website instead of CloudShell
    upload.mkdir(exist_ok=True)
    for name in ("app.zip", "template.yaml"):
        shutil.copy(bundle / name, upload / name)
    if len(sys.argv) > 1:  # python deploy/build.py my-bucket: the form on the AWS website already knows the bucket
        form = (upload / "template.yaml").read_text(encoding="utf-8")
        form = form.replace("CodeBucket: {Type: String,", f"CodeBucket: {{Type: String, Default: {sys.argv[1]},")
        (upload / "template.yaml").write_text(form, encoding="utf-8", newline="\n")
    names = zipfile.ZipFile(bundle / "app.zip").namelist()
    assert not [n for n in names if n.endswith(".env") or n.startswith("data/")], "a private file is in the package"
    print(f"{size:.0f} MB of libraries, app.zip {(bundle / 'app.zip').stat().st_size / 1e6:.0f} MB, {len(names)} files")
