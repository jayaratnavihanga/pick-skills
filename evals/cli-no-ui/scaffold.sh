#!/usr/bin/env bash
# Fixture: a Python CLI with no UI.
set -e
cd "${1:-.}"
cat > README.md <<"MD"
# logsift

A command-line tool that tails JSON log files, filters them with a small query language (`level>=warn and service=api`), and prints coloured summaries. No server, no UI beyond terminal output.
MD
cat > pyproject.toml <<"TOML"
[project]
name = "logsift"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["typer>=0.12", "rich>=13"]
TOML
