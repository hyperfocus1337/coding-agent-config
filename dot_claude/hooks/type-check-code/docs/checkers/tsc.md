# tsc

How the hook finds the TypeScript projects to check and the `tsc` to run.

## Projects

For each changed TypeScript file, the hook takes the nearest `tsconfig.json`, from the folder of the file up to the repository root. It runs each project that it finds once, from the repository root:

| Nearest `tsconfig.json` | Command                                  |
| ----------------------- | ---------------------------------------- |
| At the root             | `tsc --noEmit`                           |
| In a subfolder          | `tsc --noEmit -p <folder>/tsconfig.json` |
| None, up to the root    | None: the file starts no check           |

So the paths in the errors are always relative to the root. A project with no changed file does not run, so its old errors do not block the stop. An old error in a project that does run still blocks, also when it is in a file that the project imports from another folder.

A `tsconfig.json` with `"files": []` that only lists `references` checks nothing with `tsc --noEmit`. The hook does not follow the references.

## The tsc binary

The hook runs `node_modules/.bin/tsc` from the nearest folder that holds one, from the folder of the project up to the repository root. When there is none, it runs `tsc` from `PATH`. So each project gets its own TypeScript version when its dependencies are installed.

The search skips a `tsc` that is not executable, and a `node_modules` folder with files that git tracks. A clone brings tracked files, so such a `tsc` is a program of the repository that you did not install, and the hook must not run it without a question. The hook does not check the `tsc` on `PATH`: when you start the agent with the `node_modules/.bin` of a repository on `PATH`, for example with `pnpm exec`, the hook can run the `tsc` in it.

## Content mappers

A `tsconfig.json` with `contentMappers`, for example to check `.astro` files, needs the `--runExternalCode` flag of TypeScript 7. Without it, `tsc` stops with `error TS18068`. The flag lets `tsc` run code that the project names, so the hook passes it only in a repository where you set this key in your own terminal:

```sh
git config agent-hook.type-check-code.tsc-external-code true
```

Set it only in a repository that you trust, and only when its `tsc` knows the flag. The key applies to all TypeScript projects of the repository. A value that is not a boolean keeps the flag off.

## Time limit

At most 4 projects run at once, because each run loads a whole project. All programs of one check share the limit of 50 s, so a project that waits for its turn has less time, and after 50 s no project starts. Each project that does not finish gives its own [coverage notice](../usage/failures.md).
