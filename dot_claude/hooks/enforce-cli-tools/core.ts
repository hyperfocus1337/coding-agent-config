/**
 * The enforce-cli-tools matcher: finds a banned CLI tool in command position
 * and builds the block message. Pure: the adapters read the rules file, the
 * allowlist file and the environment, and pass the text in.
 *
 * Adapters: hooks/register.ts (Claude Code mod), pi.ts (pi and omp),
 * command.ts (Codex command hook).
 */

export interface Rule {
  tool: string;
  replacement: string;
}

/**
 * The text of `rules` -> its rules. One "<banned> <replacement>" pair per
 * line, blank and # lines skipped. The replacement takes the rest of the
 * line, so "pnpm dlx" survives whole.
 */
export function parseRules(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const line of text.split("\n")) {
    const match = /^\s*(\S+)\s+(.*\S)\s*$/.exec(line);
    if (match?.[1] && match[2] && !match[1].startsWith("#"))
      rules.push({ tool: match[1], replacement: match[2] });
  }
  return rules;
}

/**
 * The tools this repo or session may still use: the first word of each line
 * of `.agent-allow-cli-tools`, and the AGENT_ALLOW_CLI_TOOLS value split on
 * whitespace or colons.
 */
export function allowList(file: string, env = ""): Set<string> {
  const fromFile = file
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[0] ?? "")
    .filter((tool) => tool && !tool.startsWith("#"));
  const fromEnv = env.split(/[\s:]+/).filter(Boolean);
  return new Set([...fromFile, ...fromEnv]);
}

/**
 * The programs that run the command in their arguments, each with its flags
 * that take the next word as a value: `sudo -u root npm i` runs npm.
 */
const WRAPPERS = new Map<string, RegExp | undefined>([
  ["sudo", /^-([AbEHiknPSs]*[CDghpRrTtUu]|-(user|group|host|prompt|chdir))$/],
  ["env", /^-([0iv]*[CPSu]|-(unset|chdir))$/],
  ["command", undefined],
  ["builtin", undefined],
  ["exec", /^-[cl]*a$/],
  ["nohup", undefined],
  ["timeout", /^-([fpv]*[ks]|-(signal|kill-after))$/],
  ["nice", /^-(n|-adjustment)$/],
  ["stdbuf", /^-([eio]|-(input|output|error))$/],
  ["xargs", /^-([0oprtx]*[aDdEIJLnPRSs]|-(arg-file|delimiter|max-args|max-procs|max-lines))$/],
  ["caffeinate", /^-[dimsu]*[tw]$/],
  ["corepack", undefined],
  ["time", /^-([apv]*[of]|-(format|output))$/],
]);

/** The words before a command that the shell itself reads. */
const KEYWORDS = new Set("if then elif else while until do ! { } time coproc".split(" "));

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "fish"]);

/** The shell flags that take the next word as a value: `bash -oe errexit`. */
const SHELL_VALUES = /^([-+]\w*[oO]\w*|--(rcfile|init-file))$/;

/** The same in zsh and fish, where a value can touch its flag: `zsh -oerrexit`. */
const ATTACHED_VALUES = /^[-+][^\Wo]*o$/;

/** Marks a descriptor that writes to the pipe. A heredoc ends in a newline, so it differs. */
const PIPE = "|";

/**
 * The names of the commands that `words`, one simple command, runs. `stdin`
 * is the heredoc text that reaches it, which a shell with no script runs.
 * `bare` is that of commandsRun.
 */
function namesOf(words: string[], stdin: string, bare: boolean): string[] {
  let wrapper = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? "";
    // Step over what precedes the real command: `CI=1 npm`, `timeout -s KILL 30 npm`.
    if (/^\w[\w-]*(\[.*\])?\+?=/.test(word)) continue;
    if (word.startsWith("-")) {
      if (wrapper === "command" && /^-p?[vV]/.test(word)) return []; // a lookup
      if (WRAPPERS.get(wrapper)?.test(word)) i++;
      continue;
    }
    if (wrapper && /^[\d.]+[smhd]?$/.test(word)) continue;
    const name = word.slice(word.lastIndexOf("/") + 1); // /usr/bin/npm -> npm
    if (WRAPPERS.has(name)) {
      wrapper = name;
      continue;
    }
    const args = words.slice(i + 1);
    if (name === "eval") return commandsRun(args.join(" "), bare);
    if (!SHELLS.has(name)) return [name];
    // `bash script.sh -c x` gives -c to the script, so only flags may precede it.
    let next = 0;
    let flags = "";
    const attached = name === "zsh" || name === "fish";
    for (; /^[-+]/.test(args[next] ?? ""); next++) {
      const flag = args[next] ?? "";
      if (/^--?$/.test(flag)) {
        next++;
        break;
      }
      if (/^-\w/.test(flag)) flags += attached ? flag.replace(/o.*/, "") : flag;
      if ((attached ? ATTACHED_VALUES : SHELL_VALUES).test(flag)) next++;
    }
    // dash has no ((...)) command, and sh is dash on some systems.
    const math = name !== "dash" && name !== "sh";
    if (flags.includes("c")) return [name, ...commandsRun(args[next] ?? "", math)];
    const readsStdin = flags.includes("s") || next >= args.length;
    return readsStdin ? [name, ...commandsRun(stdin, math)] : [name];
  }
  return [];
}

/**
 * The command that each part of the line runs. Only these positions are
 * checked, so `rg npm` and `git commit -m "drop npm"` stay clean. One pass reads
 * quotes, comments, heredocs and substitutions together, because each of them
 * can hold the marks of the others. shortcut: no expansion, so a name in a
 * variable or an alias is not seen; that needs a running shell. Without `bare`,
 * a ((...)) that is a command of its own is two subshells, not arithmetic.
 */
export function commandsRun(text: string, bare = true): string[] {
  const found: string[] = [];
  let at = 0;
  let end = text.length;
  let bodyEnd = 0; // where the line after the heredocs of this line starts

  /** The match of a sticky pattern here, stepped over. */
  const take = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (match) at = pattern.lastIndex;
    return match;
  };

  /**
   * Steps over a $(...), backticks or ${...} here, and returns its text. With
   * `literal`, single quotes in a ${...} quote; in double quotes they do not.
   */
  function substitution(literal: boolean): string {
    const start = at;
    if (take(/\$(?=\()/y)) {
      if (!arithmetic()) {
        at++;
        list(")");
      }
    } else if (take(/`/y)) list("`");
    else if (take(/\$\{/y)) quoted("}", literal);
    return text.slice(start, at);
  }

  const notArithmetic = new Set<number>(); // so nested (( are not tried again and again

  /**
   * Steps over a ((...)) here, in which only a substitution runs. False when it
   * does not end in )), as `((npm i); ls)`: then it is a subshell.
   */
  function arithmetic(): boolean {
    if (!text.startsWith("((", at) || notArithmetic.has(at)) return false;
    const back = [at, bodyEnd, found.length] as const;
    at += 2;
    for (let depth = 0; at < end;) {
      if (substitution(true) || take(/\\[^]|'[^']*'?/y)) continue;
      const char = text[at++];
      if (char === '"') quoted('"');
      else if (char === "(") depth++;
      else if (char === ")" && depth-- === 0) {
        if (text[at] !== ")") break;
        at++;
        return true;
      }
    }
    [at, bodyEnd, found.length] = back;
    notArithmetic.add(at);
    return false;
  }

  /** Text up to `close` in which only a substitution runs. */
  function quoted(close: string, literal = false): string {
    let value = "";
    while (at < end) {
      const char = text[at] ?? "";
      const nested = substitution(literal);
      const single = literal && take(/'[^']*'?/y);
      if (nested) value += nested;
      else if (single) value += single[0];
      else if (char === "\\") {
        const next = text[at + 1] ?? "";
        value += next === "\n" ? "" : /["$`\\]/.test(next) ? next : char + next;
        at += 2;
      } else {
        at++;
        if (char === close) break;
        value += close === "}" && char === '"' ? quoted('"') : char;
      }
    }
    return value;
  }

  /** Steps over the delimiter of a heredoc, and returns the body. */
  function heredoc(dash: boolean): string {
    const raw = take(/[ \t]*((?:\\.|'[^'\n]*'|"[^"\n]*"|[^\s;&|<>()'"\\])+)/y)?.[1];
    if (!raw) return "";
    const literal = /['"\\]/.test(raw);
    const delimiter = raw.replace(/['"\\]/g, "");
    const start = bodyEnd > at ? bodyEnd : text.indexOf("\n", at) + 1;
    if (!start) return "";
    for (let row = start; row < end;) {
      const newline = text.indexOf("\n", row);
      const next = newline < 0 ? end : newline;
      const line = text.slice(row, next);
      // <<- also strips leading tabs from the closing line.
      if ((dash ? line.replace(/^\t+/, "") : line) === delimiter) {
        // The shell runs nothing in the body of a quoted delimiter (<<'EOF').
        if (!literal) {
          const back = [at, end] as const;
          [at, end] = [start, row];
          quoted("");
          [at, end] = back;
        }
        bodyEnd = next + 1;
        return text.slice(start, row);
      }
      row = next + 1;
    }
    // No closing line: the << of for ((i = 1 << n; ...)), or a literal body that is cut off.
    if (literal) bodyEnd = end;
    return "";
  }

  /** Reads commands up to `close`. With `data`, the words are not commands. */
  function list(close: string, data = false) {
    let words: string[] = [];
    let word: string | undefined; // undefined between two words
    // What each descriptor reads or writes: the text of a heredoc, or PIPE.
    let fds = new Map([["1", PIPE]]);
    let target: { fd: string; copies: boolean } | undefined; // the next word is its file
    let piped = false; // the command before this one ends in a pipe
    let pattern = false; // in the pattern of a case arm

    const endWord = () => {
      if (word === undefined) return;
      if (target) {
        // `<&3` copies descriptor 3, and `<&3-` moves it.
        fds.set(target.fd, (target.copies && fds.get(word.replace(/-$/, ""))) || "");
        target = undefined;
      } else if (words.length || !KEYWORDS.has(word)) words.push(word);
      if (words[0] === "case" && words.length > 2 && word === "in") {
        pattern = true;
        words = [];
      } else if (words[0] === "esac") {
        pattern = false;
        words = [];
      } else if (words[0] === "function" && word === "{") words = [];
      word = undefined;
    };
    const endCommand = (pipes = false) => {
      endWord();
      const stdin = fds.get("0") ?? "";
      const names = data || pattern ? [] : namesOf(words, stdin, bare);
      found.push(...names);
      // `cat <<EOF | bash` gives the heredoc to the shell, if cat has no file to read.
      const forwards =
        names.join(" ") === "cat" && /(^|\/)cat$/.test(words.at(-1) ?? "") && fds.get("1") === PIPE;
      fds = new Map([["1", PIPE]]);
      if (pipes && forwards) fds.set("0", stdin);
      words = [];
      target = undefined;
      piped = pipes;
    };

    while (at < end) {
      const char = text[at] ?? "";
      let match: RegExpExecArray | null;
      if (char === close && char !== ")") {
        at++;
        break;
      } else if (char === ")") {
        endCommand();
        at++;
        if (pattern) pattern = false;
        else if (close === ")") return;
      } else if (take(/\\\n/y)) {
        // A continued line.
      } else if (char === "\\") {
        word = (word ?? "") + (text[at + 1] ?? "");
        at += 2;
      } else if ((match = take(/\$'((?:\\[^]|[^'\\])*)'?|'([^']*)'?/y))) {
        word = (word ?? "") + (match[1] ?? match[2] ?? "");
      } else if (take(/"/y)) {
        word = (word ?? "") + quoted('"');
      } else if (take(/[<>]\(/y)) {
        list(")");
        word = (word ?? "") + "<()";
      } else if ((match = take(/<<<|<<-?|<>|&>>?|[<>]&|>>|>\||[<>]/y))) {
        const operator = match[0];
        let fd = operator.startsWith("<") ? "0" : "1";
        // The 2 of 2>file. With a quote or a backslash, '2'>file, it is an argument.
        const before = Math.max(0, match.index - (word?.length ?? 0) - 1);
        if (word && /^[^'"\\]?\d+$/.test(text.slice(before, match.index))) {
          fd = String(Number(word));
          word = undefined;
        }
        endWord();
        if (/^<<-?$/.test(operator)) fds.set(fd, heredoc(operator === "<<-"));
        else target = { fd, copies: /^[<>]&$/.test(operator) };
      } else if (take(/;[;&|]&?/y)) {
        endCommand();
        pattern = true;
      } else if (char === "\n") {
        // The command after a pipe can start on a later line.
        if (!piped || word !== undefined || words.length) endCommand();
        at = Math.max(at + 1, bodyEnd);
      } else if (take(/\|(?!\|)&?/y)) {
        endCommand(true);
      } else if (/[;&|]/.test(char)) {
        endCommand();
        at++;
      } else if (char === "(") {
        if (take(/\(\s*\)/y)) {
          // The name of a function: its body comes next.
          words = [];
          word = undefined;
        } else {
          // A subshell can touch a keyword, `if(`, and follow `time -p`.
          if (!pattern && !words.length && KEYWORDS.has(word ?? "")) endWord();
          if (word === undefined && words.join(" ") === "-p") words = [];
          // After a word, ( opens an array, a glob or a regex, not a subshell.
          if (word !== undefined || words.length) {
            at++;
            list(")", true);
            word = (word ?? "") + "()";
          } else if (pattern || !bare || !arithmetic()) {
            at++;
            if (!pattern) list(")", data);
          }
        }
      } else if (/\s/.test(char)) {
        endWord();
        at++;
      } else if (char === "#" && word === undefined) {
        take(/[^\n]*/y);
      } else {
        const nested = substitution(true);
        word = (word ?? "") + (nested || char);
        if (!nested) at++;
      }
    }
    endCommand();
  }

  list("");
  return found;
}

/** The first banned, not allowlisted tool the line runs, or undefined. */
export function violation(line: string, rules: Rule[], allowed: Set<string>): Rule | undefined {
  for (const command of commandsRun(line))
    for (const rule of rules) if (command === rule.tool && !allowed.has(command)) return rule;
  return undefined;
}

/**
 * The line with each banned tool that it runs swapped for its replacement, so
 * the model can retry in one turn. Empty for a multi-line command: the model
 * already has it, and a script-long hint only costs context. Empty too when the
 * hook would block the result, as for `n"p"m i`, or when a quoted name would
 * become several words, as in `"pnpm dlx" vite`.
 */
export function suggest(line: string, rules: Rule[], allowed: Set<string>): string {
  if (line.includes("\n")) return "";
  let result = line;
  let reads = 0; // the characters that the matcher reads again
  for (const { tool, replacement } of rules) {
    if (allowed.has(tool)) continue;
    const text = result;
    const runs = (command: string) => commandsRun(command).filter((name) => name === tool).length;
    const before = runs(text);
    if (!before) continue;
    const escaped = tool.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const word = new RegExp(`(?<![A-Za-z0-9_.-])${escaped}(?![A-Za-z0-9_.-])`, "g");
    // shortcut: one matcher run per mention, so no suggestion above 1,000,000 characters
    // in all runs, record source offsets in commandsRun when a real line needs more.
    reads += (text.match(word)?.length ?? 0) * text.length;
    if (reads > 1_000_000) return "";
    // A mention is a command if the matcher finds one less when its name changes.
    result = text.replace(word, (name, at: number) => {
      const end = at + name.length;
      return runs(`${text.slice(0, end)}_${text.slice(end)}`) < before ? replacement : name;
    });
    if (/\s/.test(replacement) && commandsRun(result).includes(replacement)) return "";
  }
  return violation(result, rules, allowed) ? "" : result;
}

/**
 * The command that adds the allow files to the exclude file of the repo, which
 * all worktrees share. Not .gitignore: the list is for the user of this hook.
 */
const excludeCommand = (root: string) =>
  `echo '.agent-allow-*' >> "$(git -C "${root}" rev-parse --path-format=absolute --git-path info/exclude)"`;

/** The reason the model reads when the call is blocked. */
export function blockMessage(
  line: string,
  rule: Rule,
  rules: Rule[],
  allowed: Set<string>,
  root: string,
): string {
  const suggested = suggest(line, rules, allowed);
  return [
    `Blocked: \`${rule.tool}\` is not allowed here, use \`${rule.replacement}\` instead.`,
    ...(suggested ? [`  suggested: ${suggested}`] : []),
    "",
    "Allow it anyway with one of:",
    `  * add "${rule.tool}" to ${root}/.agent-allow-cli-tools (persistent, per-repo),`,
    `    and keep it out of git: ${excludeCommand(root)}`,
    `  * the user starts the agent with AGENT_ALLOW_CLI_TOOLS=${rule.tool} (one session, colon-separated);`,
    "    a prefix on the command has no effect",
  ].join("\n");
}
