# Python: pyrefly

The pyrefly checker follows the [pyrefly agentic-loop advice](https://pyrefly.org/blog/pyrefly-agentic-loop): run `pyrefly check` at the project root on a stop and give the errors to the model. pyrefly ships no hook of its own, see [`hook-alternatives.md`](../../../../../docs/research/hooks/hook-alternatives.md).

## Python environment

`uv tool install pyrefly` installs the checker, not the dependencies of the application into the Python interpreter that pyrefly queries. Use the dependency setup of the project to install its declared dependencies in that environment. Prefer the environment of the project when the repository defines one, rather than a shared interpreter.

Verify that the pyrefly configuration defines the correct import roots, including any nested application folder, and that pyrefly uses the intended interpreter. The hook does not infer import roots from changed files, install dependencies, or create `pyrefly.toml`. Missing-import errors still block the stop, but not always in Claude Code, see [Failure behavior](../usage/failures.md).
