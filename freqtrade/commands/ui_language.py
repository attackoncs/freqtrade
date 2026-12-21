"""Add the local language selector to a downloaded FreqUI distribution."""

import json
from pathlib import Path


UI = Path(__file__).resolve().parents[1] / "rpc/api_server/ui"
SCRIPT = '<script defer src="/assets/ft-language.js"></script>'


def install_ui_language(folder: Path) -> None:
    index = folder / "index.html"
    if not index.is_file():
        return
    html = index.read_text(encoding="utf-8")
    if "</head>" not in html:
        return

    messages = {
        key: value
        for source in sorted(UI.glob("zh-*.json"))
        for key, value in json.loads(source.read_text(encoding="utf-8")).items()
    }
    script = (UI / "language.js").read_text(encoding="utf-8")
    bundle = f"({script})({json.dumps(messages, ensure_ascii=False)});\n"
    assets = folder / "assets"
    assets.mkdir(exist_ok=True)
    target = assets / "ft-language.js"
    if target.exists() and SCRIPT not in html:
        return  # Preserve any unrelated file provided by a future UI release.
    target.write_text(bundle, encoding="utf-8")
    if SCRIPT not in html:
        index.write_text(html.replace("</head>", f"  {SCRIPT}\n</head>", 1), encoding="utf-8")
