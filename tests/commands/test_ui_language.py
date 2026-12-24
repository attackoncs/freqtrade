from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

from freqtrade.commands.deploy_ui import download_and_install_ui, read_ui_version
from freqtrade.commands.ui_language import install_ui_language


INDEX = '<html><head><script src="/assets/app.js"></script></head><body>FreqUI</body></html>'
SCRIPT = "/assets/ft-language.js"


class TestUILanguage(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.index = self.folder / "index.html"

    def assert_language_installed(self):
        html = self.index.read_text(encoding="utf-8")
        self.assertEqual(html.count(SCRIPT), 1)
        self.assertLess(html.index(SCRIPT), html.index("</head>"))
        self.assertIn('<script src="/assets/app.js"></script>', html)
        self.assertIn("<body>FreqUI</body>", html)
        bundle = (self.folder / SCRIPT.lstrip("/")).read_text(encoding="utf-8")
        self.assertIn("Username", bundle)
        self.assertIn("用户名", bundle)
        # Market / strategy helpers are installed alongside language when sources exist.
        market_src = (
            Path(__file__).resolve().parents[2] / "freqtrade/rpc/api_server/ui/market-selector.js"
        )
        if market_src.is_file():
            self.assertIn("/assets/ft-market-selector.js", html)
            self.assertEqual(html.count("/assets/ft-market-selector.js"), 1)
            self.assertTrue((self.folder / "assets/ft-market-selector.js").is_file())

    def test_skip_without_index(self):
        install_ui_language(self.folder)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_repeat_install_preserves_html(self):
        self.index.write_text(INDEX, encoding="utf-8")
        install_ui_language(self.folder)
        self.assert_language_installed()
        original = self.index.read_bytes()
        install_ui_language(self.folder)
        self.assert_language_installed()
        self.assertEqual(self.index.read_bytes(), original)

    def test_download_includes_language_assets(self):
        archive = BytesIO()
        with ZipFile(archive, "w") as ui:
            ui.writestr("index.html", INDEX)
            ui.writestr("assets/", "")
            ui.writestr("assets/app.js", "start()")
        with patch("freqtrade.commands.deploy_ui.requests.get") as get:
            get.return_value.content = archive.getvalue()
            download_and_install_ui(self.folder, "https://example.com/ui.zip", "v3.3.1")
        self.assert_language_installed()
        self.assertEqual((self.folder / "assets/app.js").read_bytes(), b"start()")
        self.assertEqual(read_ui_version(self.folder), "v3.3.1")

    def test_preserve_unrelated_assets(self):
        self.index.write_text(INDEX, encoding="utf-8")
        target = self.folder / "assets/ft-language.js"
        target.parent.mkdir()
        target.write_bytes(b"unrelated")
        install_ui_language(self.folder)
        self.assertEqual(target.read_bytes(), b"unrelated")
        self.assertEqual(self.index.read_text(encoding="utf-8"), INDEX)

    def test_skip_unrecognized_page(self):
        self.index.write_bytes(b"<html></html>")
        install_ui_language(self.folder)
        self.assertEqual(self.index.read_bytes(), b"<html></html>")
        self.assertFalse((self.folder / "assets").exists())
