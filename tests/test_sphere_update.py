import io
import json
import sys
import unittest
import webbrowser
from email.message import Message
from http.client import IncompleteRead
from pathlib import Path
from urllib import error


ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "desktop"))
from sphere_update import (  # noqa: E402
    OFFICIAL_WEBSITE,
    VERSION_URL,
    UpdateCheckError,
    check_for_update,
    compare_versions,
    fetch_latest_version,
    parse_version,
)


class Response(io.BytesIO):
    def __init__(self, payload, status=200, content_type="application/json"):
        super().__init__(payload)
        self.status = status
        self.headers = Message()
        self.headers["Content-Type"] = content_type


class VersionTests(unittest.TestCase):
    def test_versions_are_compared_numerically_in_each_part(self):
        self.assertEqual(compare_versions("v.1.000.1", "v.1.0.1"), 0)
        self.assertEqual(compare_versions("v.1.010.0", "v.1.002.99"), 1)
        self.assertEqual(compare_versions("v.1.9.99", "v.1.10.0"), -1)
        self.assertEqual(compare_versions("v.1.999.99", "v.2.0.0"), -1)
        self.assertEqual(compare_versions("v.1.000.10", "v.1.000.2"), 1)
        self.assertEqual(compare_versions("v.1.000.2", "v.1.000.1"), 1)
        self.assertEqual(compare_versions("v.1.00.004", "v.1.000.2"), 1)
        self.assertEqual(compare_versions("v.1.00.004", "v.1.0.4"), 0)
        self.assertEqual(parse_version("v.1.000.1"), (1, 0, 1))
        self.assertEqual(parse_version("v.1.00.004"), (1, 0, 4))

    def test_invalid_versions_are_rejected(self):
        for version in ("1.0.0", "v.1.0", "v.1.0.1.2", "v.1.a.1", "v.1.0.1\n", None):
            with self.subTest(version=version), self.assertRaises(ValueError):
                parse_version(version)

    def test_endpoint_shape_and_request(self):
        payload = (ROOT / "public/executor/version.json").read_bytes()
        self.assertEqual(json.loads(payload), {"version": "v.1.00.004"})

        def open_url(req, timeout):
            self.assertEqual(req.full_url, VERSION_URL)
            self.assertEqual(req.get_header("Accept"), "application/json")
            self.assertEqual(timeout, 10)
            return Response(payload)

        self.assertEqual(fetch_latest_version(open_url), "v.1.00.004")

    def test_endpoint_errors_are_explicit(self):
        for payload, status, content_type, message in (
            (b"not json", 200, "application/json", "invalid JSON"),
            (b'{"version":"v.1.00.004","extra":1}', 200, "application/json", "invalid response shape"),
            (b'{"version":"1.0.0"}', 200, "application/json", "invalid version"),
            (b'{"version":"v.1.00.004"}', 200, "text/html", "application/json"),
            (b"", 503, "application/json", "HTTP 503"),
        ):
            with self.subTest(message=message), self.assertRaisesRegex(UpdateCheckError, message):
                fetch_latest_version(lambda *_args, **_kwargs: Response(payload, status, content_type))

        with self.assertRaisesRegex(UpdateCheckError, "Could not reach"):
            fetch_latest_version(lambda *_args, **_kwargs: (_ for _ in ()).throw(error.URLError("offline")))
        with self.assertRaisesRegex(UpdateCheckError, "Could not reach"):
            fetch_latest_version(lambda *_args, **_kwargs: (_ for _ in ()).throw(IncompleteRead(b"")))

    def test_only_newer_versions_show_notice_and_open_official_page(self):
        notices, errors, opened = [], [], []

        def check(current, latest):
            return check_for_update(current, notices.append, errors.append, opened.append, lambda: latest)

        self.assertTrue(check("v.1.000.1", "v.1.001.0"))
        self.assertEqual(notices, ["Update on the website"])
        self.assertEqual(opened, [OFFICIAL_WEBSITE])
        self.assertEqual(errors, [])
        self.assertTrue(check("v.1.000.2", "v.1.00.004"))
        self.assertFalse(check("v.1.00.004", "v.1.00.004"))
        self.assertEqual(len(notices), 2)
        self.assertEqual(len(opened), 2)
        self.assertFalse(check("v.1.000.1", "v.1.0.1"))
        self.assertFalse(check("v.2.0.0", "v.1.999.99"))
        self.assertEqual(len(notices), 2)
        self.assertEqual(len(opened), 2)

    def test_failures_never_claim_up_to_date_or_open_a_page(self):
        notices, errors, opened = [], [], []

        def unavailable():
            raise UpdateCheckError("offline")

        self.assertIsNone(check_for_update("v.1.000.1", notices.append, errors.append, opened.append, unavailable))
        self.assertIsNone(check_for_update("invalid", notices.append, errors.append, opened.append, lambda: "v.2.0.0"))
        self.assertIsNone(check_for_update("v.1.000.1", notices.append, errors.append, opened.append, lambda: "invalid"))
        self.assertTrue(all(message.startswith("Unable to check for updates:") for message in errors))
        self.assertEqual(notices, [])
        self.assertEqual(opened, [])

    def test_browser_failure_is_reported(self):
        errors = []
        check_for_update("v.1.000.1", lambda _message: None, errors.append,
                         lambda _url: False, lambda: "v.2.0.0")
        self.assertIn(OFFICIAL_WEBSITE, errors[0])

        def unavailable_browser(_url):
            raise webbrowser.Error("browser unavailable")

        check_for_update("v.1.000.1", lambda _message: None, errors.append,
                         unavailable_browser, lambda: "v.2.0.0")
        self.assertIn("browser unavailable", errors[1])


if __name__ == "__main__":
    unittest.main()
