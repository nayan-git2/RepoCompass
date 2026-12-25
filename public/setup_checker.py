#!/usr/bin/env python3
"""Read-only checks for repository tool versions."""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path


CONFIG_PATH = Path(__file__).with_name("setup-requirements.json")
VERSION_PATTERN = re.compile(r"(?<!\d)(\d+)\.(\d+)(?:\.(\d+))?")

# Commands and arguments are deliberately fixed here. The downloaded JSON can
# set minimums and help text, but it cannot make this script run arbitrary code.
VERSION_COMMANDS = {
    "git": ("--version",),
    "node": ("--version",),
    "go": ("version",),
    "rustc": ("--version",),
    "java": ("--version",),
    "clang++": ("--version",),
    "ruby": ("--version",),
    "php": ("--version",),
    "dotnet": ("--version",),
    "swift": ("--version",),
    "kotlinc": ("-version",),
    "dart": ("--version",),
    "R": ("--version",),
    "elixir": ("--version",),
    "erl": ("-noshell", "-eval", 'io:format("~s.0.0", [erlang:system_info(otp_release)]), halt().'),
    "scalac": ("-version",),
    "ghc": ("--version",),
    "clojure": ("--version",),
    "perl": ("-e", "print $^V"),
    "lua": ("-v",),
}
VERSION_PATTERNS = {
    "elixir": re.compile(r"\bElixir\s+(\d+\.\d+(?:\.\d+)?)"),
}


def version_tuple(value, pattern=None):
    """Read the first major.minor[.patch] version from a tool's output."""
    match = pattern.search(value) if pattern else VERSION_PATTERN.search(value)
    if not match:
        return None
    if pattern:
        match = VERSION_PATTERN.search(match.group(1))
        if not match:
            return None
    return tuple(int(part or 0) for part in match.groups())


def display_version(version):
    return ".".join(str(part) for part in version)


def compare_versions(current, minimum):
    current = current + (0,) * (3 - len(current))
    minimum = minimum + (0,) * (3 - len(minimum))
    return current >= minimum


def check_command(command):
    arguments = VERSION_COMMANDS.get(command)
    if arguments is None:
        return None, "unsupported tool command in config (not run)"
    executable = shutil.which(command)
    if executable is None:
        return None, "not found on PATH"

    try:
        result = subprocess.run(
            [executable, *arguments],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            universal_newlines=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        return None, "could not read version: {0}".format(error)

    output = (result.stdout or result.stderr).strip()
    version = version_tuple(output, VERSION_PATTERNS.get(command))
    if result.returncode != 0 or version is None:
        return None, "could not understand version output: {0}".format(output or "no output")
    return version, display_version(version)


def check_python():
    version = tuple(sys.version_info[:3])
    return version, display_version(version)


def check_tool(tool):
    if not isinstance(tool, dict):
        return False, "invalid tool entry in config"

    command = tool.get("command")
    if command != "python-runtime" and (not isinstance(command, str) or command not in VERSION_COMMANDS):
        return False, "unsupported tool command in config (not run)"
    minimum_value = tool.get("minimum_version", "")
    if not isinstance(minimum_value, str):
        return False, "invalid minimum version in config"
    minimum = version_tuple(minimum_value)
    if minimum is None:
        return False, "invalid minimum version in config"

    if command == "python-runtime":
        current, detail = check_python()
    else:
        current, detail = check_command(command)

    if current is None:
        return False, detail
    if not compare_versions(current, minimum):
        return False, "found {0}; needs {1} or newer".format(detail, tool["minimum_version"])
    return True, "found {0} (minimum {1})".format(detail, tool["minimum_version"])


def main():
    try:
        with CONFIG_PATH.open("r", encoding="utf-8") as config_file:
            config = json.load(config_file)
        tools = config["tools"]
        if not isinstance(tools, list):
            raise ValueError("the 'tools' setting must be a list")
    except (OSError, json.JSONDecodeError, KeyError, ValueError) as error:
        print("Could not read setup-requirements.json: {0}".format(error))
        print("Keep the JSON config file next to setup_checker.py and try again.")
        return 2

    print("RepoCompass setup check (read-only)")
    print("Requirements file: {0}".format(CONFIG_PATH.name))
    print("This script only reads tool version output. It does not install or change anything.\n")

    problems = []
    for tool in tools:
        passed, detail = check_tool(tool)
        status = "OK" if passed else "NEEDS ATTENTION"
        print("[{0}] {1}: {2}".format(status, tool.get("name", "Tool"), detail))
        if not passed:
            fix = tool.get("fix", "Check the tool's official installation instructions.")
            print("       Fix: {0}".format(fix))
            problems.append(tool.get("name", "Tool"))

    if problems:
        print("\nFinished. Review the fix steps above, then run this checker again.")
        return 1
    print("\nEverything meets the configured minimums. You are ready for the next setup step.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
