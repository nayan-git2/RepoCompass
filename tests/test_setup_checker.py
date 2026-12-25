import importlib.util
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


SCRIPT_PATH = Path(__file__).resolve().parents[1] / "public" / "setup_checker.py"
SPEC = importlib.util.spec_from_file_location("setup_checker", SCRIPT_PATH)
setup_checker = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(setup_checker)


class SetupCheckerTests(unittest.TestCase):
    def test_version_tuple_reads_major_minor_and_patch(self):
        self.assertEqual(setup_checker.version_tuple("node v22.12.1"), (22, 12, 1))
        self.assertEqual(setup_checker.version_tuple("OTP 27.0.0"), (27, 0, 0))
        self.assertIsNone(setup_checker.version_tuple("version unavailable"))

    def test_version_comparison_handles_missing_patch(self):
        self.assertTrue(setup_checker.compare_versions((22, 12), (22, 12, 0)))
        self.assertFalse(setup_checker.compare_versions((22, 11, 9), (22, 12, 0)))

    def test_config_cannot_override_safe_version_arguments(self):
        result = SimpleNamespace(returncode=0, stdout="v22.12.1", stderr="")
        tool = {
            "name": "Node.js",
            "command": "node",
            "minimum_version": "22.12.0",
            "version_args": ["-e", "raise SystemExit('unexpected')"],
        }
        with patch.object(setup_checker.shutil, "which", return_value="/usr/bin/node"), patch.object(
            setup_checker.subprocess, "run", return_value=result
        ) as run:
            passed, detail = setup_checker.check_tool(tool)

        self.assertTrue(passed, detail)
        self.assertEqual(run.call_args.args[0], ["/usr/bin/node", "--version"])

    def test_unknown_commands_are_rejected_before_execution(self):
        with patch.object(setup_checker.shutil, "which") as which:
            current, detail = setup_checker.check_command("unknown-command")

        self.assertIsNone(current)
        self.assertIn("not run", detail)
        which.assert_not_called()

    def test_erlang_version_command_returns_a_parseable_version(self):
        self.assertIn("~s.0.0", setup_checker.VERSION_COMMANDS["erl"][-1])

    def test_elixir_parser_ignores_the_erts_version(self):
        output = "Erlang/OTP 27 [erts-15.2.7]\nElixir 1.20.0 (compiled with Erlang/OTP 27)"
        version = setup_checker.version_tuple(output, setup_checker.VERSION_PATTERNS["elixir"])
        self.assertEqual(version, (1, 20, 0))


if __name__ == "__main__":
    unittest.main()
