"""Add the local language selector and trade-view helpers to FreqUI."""

import json
from pathlib import Path


UI = Path(__file__).resolve().parents[1] / "rpc/api_server/ui"
SCRIPT = '<script defer src="/assets/ft-language.js"></script>'
STRATEGY_SCRIPT = '<script defer src="/assets/ft-strategy-switch.js"></script>'
MARKET_SCRIPT = '<script defer src="/assets/ft-market-selector.js"></script>'


def _inject_script(html: str, tag: str) -> str:
    if tag in html:
        return html
    return html.replace("</head>", f"  {tag}\n</head>", 1)


def _install_asset(assets: Path, src_name: str, dest_name: str) -> bool:
    src = UI / src_name
    if not src.is_file():
        return False
    (assets / dest_name).write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
    return True


def install_ui_language(folder: Path) -> None:
    index = folder / "index.html"
    if not index.is_file():
        return
    html = index.read_text(encoding="utf-8")
    if "</head>" not in html:
        return

    language_src = UI / "language.js"
    if not language_src.is_file():
        # Without the translator runtime, skip entirely (do not half-inject helpers).
        return

    messages = {
        key: value
        for source in sorted(UI.glob("zh-*.json"))
        for key, value in json.loads(source.read_text(encoding="utf-8")).items()
    }
    script = language_src.read_text(encoding="utf-8")
    bundle = f"({script})({json.dumps(messages, ensure_ascii=False)});\n"
    assets = folder / "assets"
    assets.mkdir(exist_ok=True)
    target = assets / "ft-language.js"
    # Preserve an unrelated future UI language file and do not touch index.html.
    skip_language = target.exists() and SCRIPT not in html
    if skip_language:
        return

    target.write_text(bundle, encoding="utf-8")
    html = _inject_script(html, SCRIPT)

    if _install_asset(assets, "strategy-switch.js", "ft-strategy-switch.js"):
        html = _inject_script(html, STRATEGY_SCRIPT)
    if _install_asset(assets, "market-selector.js", "ft-market-selector.js"):
        html = _inject_script(html, MARKET_SCRIPT)

    index.write_text(html, encoding="utf-8")
