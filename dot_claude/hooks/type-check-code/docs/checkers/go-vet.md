# Go: go vet

[`go vet`](https://pkg.go.dev/cmd/vet) compiles the packages, so it reports type errors, and then looks for probable mistakes, such as a `Printf` call with a wrong argument type. It is in this hook and not in `lint-code`, because it checks a whole package, and `lint-code` gives each linter one file.

## Modules

For each changed `.go` file, the hook takes the nearest `go.mod`, from the folder of the file up to the repository root. It checks each module that it finds once:

| Nearest `go.mod`     | Command                        |
| -------------------- | ------------------------------ |
| At the root          | `go vet ./...`                 |
| In a subfolder       | `go vet -C <folder> ./...`     |
| None, up to the root | None: the file starts no check |

The paths in the errors are relative to the folder of the `go.mod`, not to the root. The advice line tells this to the model.

A module whose files are all excluded by build constraints exits 1 with `no packages to vet`. The hook does not count that as an error.

## First run

The first run downloads the dependencies and compiles them. On 2026-12-24, with Go 1.27.5 and an empty cache, it took 45 s for a module with about 30 dependencies, and the second run took 0.1 s. A run that passes the 50 s limit gives a [coverage notice](../usage/failures.md). To fill the cache, run `go vet ./...` in the module one time.

When a `go.mod` needs a newer Go than the installed one, `go` downloads that version. A download that fails counts as an error and blocks the stop.
