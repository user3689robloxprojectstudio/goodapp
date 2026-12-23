"""Standalone update checker for the separate Sphere/admin.exe project."""

import json
import re
import webbrowser
from http.client import HTTPException
from urllib import error, request


VERSION_URL = "https://www.scriptsforexe.net/executor/version.json"
OFFICIAL_WEBSITE = "https://www.scriptsforexe.net/executor"
VERSION_PATTERN = re.compile(r"v\.[0-9]+\.[0-9]+\.[0-9]+")


class UpdateCheckError(Exception):
    """The installed or published version could not be verified."""


def parse_version(value):
    if not isinstance(value, str) or VERSION_PATTERN.fullmatch(value) is None:
        raise ValueError("Version must have the format v.MAJOR.MINOR.PATCH.")
    return tuple(int(part) for part in value[2:].split("."))


def compare_versions(left, right):
    left_parts = parse_version(left)
    right_parts = parse_version(right)
    return (left_parts > right_parts) - (left_parts < right_parts)


def fetch_latest_version(open_url=request.urlopen):
    try:
        req = request.Request(VERSION_URL, headers={"Accept": "application/json"})
        with open_url(req, timeout=10) as response:
            if response.status != 200:
                raise UpdateCheckError(f"The version endpoint returned HTTP {response.status}.")
            content_type = response.headers.get_content_type()
            if content_type != "application/json":
                raise UpdateCheckError("The version endpoint did not return application/json.")
            data = json.load(response)
    except error.HTTPError as exc:
        raise UpdateCheckError(f"The version endpoint returned HTTP {exc.code}.") from exc
    except (error.URLError, TimeoutError, OSError, HTTPException) as exc:
        raise UpdateCheckError(f"Could not reach the version endpoint: {exc}") from exc
    except ValueError as exc:
        raise UpdateCheckError("The version endpoint returned invalid JSON.") from exc

    if not isinstance(data, dict) or set(data) != {"version"}:
        raise UpdateCheckError("The version endpoint returned an invalid response shape.")
    try:
        parse_version(data["version"])
    except ValueError as exc:
        raise UpdateCheckError("The version endpoint returned an invalid version.") from exc
    return data["version"]


def check_for_update(current_version, show_notice, show_error, open_website=None,
                     fetch_version=None):
    if open_website is None:
        open_website = webbrowser.open
    if fetch_version is None:
        fetch_version = fetch_latest_version

    try:
        parse_version(current_version)
    except ValueError as exc:
        show_error(f"Unable to check for updates: invalid installed version ({exc})")
        return None

    try:
        latest = fetch_version()
        comparison = compare_versions(latest, current_version)
    except (UpdateCheckError, ValueError) as exc:
        show_error(f"Unable to check for updates: {exc}")
        return None

    if comparison > 0:
        show_notice("Update on the website")
        try:
            opened = open_website(OFFICIAL_WEBSITE)
        except (webbrowser.Error, OSError) as exc:
            show_error(f"Unable to open the website. Visit {OFFICIAL_WEBSITE} ({exc})")
            return True
        if opened is False:
            show_error(f"Unable to open the website. Visit {OFFICIAL_WEBSITE}")
        return True
    return False
