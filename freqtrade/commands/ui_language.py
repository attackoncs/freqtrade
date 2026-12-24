"""Add the local language selector (and trading strategy switch) to FreqUI."""

import json
from pathlib import Path


UI = Path(__file__).resolve().parents[1] / "rpc/api_server/ui"
SCRIPT = '<script defer src="/assets/ft-language.js"></script>'
STRATEGY_SCRIPT = '<script defer src="/assets/ft-strategy-switch.js"></script>'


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
    # Preserve an unrelated future UI language file, but still install strategy switch.
    skip_language = target.exists() and SCRIPT not in html
    if not skip_language:
        target.write_text(bundle, encoding="utf-8")
        if SCRIPT not in html:
            html = html.replace("</head>", f"  {SCRIPT}\n</head>", 1)

    # Trading strategy switcher (dry-run + live) — always refresh asset content.
    switch_src = UI / "strategy-switch.js"
    if switch_src.is_file():
        (assets / "ft-strategy-switch.js").write_text(
            switch_src.read_text(encoding="utf-8"), encoding="utf-8"
        )
        if STRATEGY_SCRIPT not in html:
            html = html.replace("</head>", f"  {STRATEGY_SCRIPT}\n</head>", 1)

    index.write_text(html, encoding="utf-8")
