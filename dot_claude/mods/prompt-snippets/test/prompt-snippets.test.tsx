import { expect, test } from "claude-code/testing";
import type { TestBody } from "claude-code/testing";

const FILES: Record<string, string> = {
  "lean.md": "---\nname: Lean\nplacement: prepend\norder: 20\n---\nKeep context lean.",
  "orchestrate.md": "---\nname: Orchestrate\nplacement: prepend\norder: 10\n---\nYou orchestrate.",
  "diagnose.md": "---\nname: Diagnose\ndescription: Read-only\norder: 40\n---\nDo not change code.",
  "push.md": "---\nname: Push\nplacement: append\norder: 30\n---\nPush once.",
  "notes.txt": "not a snippet",
  "empty.md": "---\nname: Empty\n---\n",
};

const BAND = {
  plugin: "prompt-snippets",
  component: "AbovePrompt",
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 30,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const;

type Engine = Parameters<TestBody>[0];
type On = Parameters<TestBody>[1];

const typed = (text: string) => ({ text, wait: false, origin: { kind: "composer" } as const });

/** Stands for the engine: a snippets folder holding FILES, and a prompt that enters as received. */
function engine(on: On) {
  on("fs.exists", () => ({ value: true }));
  on("fs.list", () => ({
    value: Object.keys(FILES).map((name) => ({
      name,
      kind: "file" as const,
      size: 1,
      mtimeMs: 0,
      isLink: false,
    })),
  }));
  on("fs.read", (_, e) => ({ value: FILES[e.path.split("/").pop() ?? ""] ?? "" }));
  on("command.register", () => ({ value: { command: "snippets" } }));
  on("ui.focus", { plugin: "*" }, () => ({}));
  on("ui.render", { component: "PromptHint" }, ($, e) => {
    const { Text } = $.ui.resolve(e);
    // As the engine draws it: the tail after " · ".
    return <Text>{e.props.tail ? `${e.props.hint} · ${e.props.tail}` : e.props.hint}</Text>;
  });
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("command.run", () => ({ text: "" }));
  on("prompt.submit", (_, e) => ({ text: e.text }));
}

async function start($: Engine) {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
}

async function focusBand($: Engine, element: string) {
  await $.ui.focus({
    component: "AbovePrompt",
    requestId: "above-prompt",
    element,
    plugin: "prompt-snippets",
    origin: { kind: "person" },
  });
}

const runSnippets = ($: Engine) =>
  $.command.run({
    command: "snippets",
    args: "",
    origin: { kind: "composer" },
    presentation: { isFullscreen: false, columns: 80 },
  });

const HINT = {
  plugin: "prompt-snippets",
  component: "PromptHint",
  props: { isDraft: false, isWorking: false, hint: "? for shortcuts" },
} as const;

async function hintLine($: Engine, surface: "terminal" | "desktop" = "terminal") {
  const ui = await $.ui.mount({ ...HINT, surface });
  const text = (await ui.find({ type: "Text" }))?.text;
  await ui.unmount();
  return text;
}

type Band = { press: (target: { key: string }) => Promise<unknown> };

/** The ring moves onto the row, then x presses the hidden toggle Button. */
async function toggle($: Engine, ui: Band, id: string) {
  await focusBand($, id);
  await ui.press({ key: "toggle" });
}

/** /snippets, x on each snippet, then Enter on the row under the ring. */
async function choose($: Engine, ids: string[]) {
  await runSnippets($);
  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  for (const id of ids) await toggle($, ui, id);
  await ui.press({ key: ids[ids.length - 1] ?? "orchestrate.md" });
  await ui.unmount();
}

test("/snippets opens the menu with only markdown snippets that have a body", async ($, on) => {
  engine(on);
  await start($);

  const closed = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await closed.find({ key: "orchestrate.md" })).toBeUndefined();
  await closed.unmount();

  await runSnippets($);
  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await ui.find({ key: "orchestrate.md" })).toBeDefined();
  expect(await ui.find({ key: "diagnose.md" })).toBeDefined();
  expect(await ui.find({ key: "notes.txt" })).toBeUndefined();
  expect(await ui.find({ key: "empty.md" })).toBeUndefined();
  await ui.unmount();
});

test("Enter on a row closes the menu and applies the toggled snippets", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["diagnose.md"]);

  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await ui.find({ key: "orchestrate.md" }), "the menu is closed").toBeUndefined();
  expect(
    await ui.findAll({ type: "Button" }),
    "the closed band draws nothing to focus, so the prompt gets the keys back",
  ).toHaveLength(0);
  await ui.unmount();
  const sent = await $.prompt.submit(typed("Why?"));
  expect(sent).toEqual(expect.objectContaining({ text: "Why?\n\nDo not change code." }));
});

test("ctrl+\\ in the open menu closes it without applying the toggles made since it opened", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["diagnose.md"]);

  await runSnippets($);
  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  await toggle($, ui, "diagnose.md");
  await toggle($, ui, "push.md");
  await ui.press({ key: "close" });
  expect(await ui.find({ key: "orchestrate.md" }), "the menu is closed").toBeUndefined();
  expect(await ui.findAll({ type: "Button" })).toHaveLength(0);
  await ui.unmount();

  const sent = await $.prompt.submit(typed("Why?"));
  expect(
    sent,
    "the selection applied before the menu opened is kept, the cancelled toggles are not",
  ).toEqual(expect.objectContaining({ text: "Why?\n\nDo not change code." }));
});

test("reopening the menu after a cancel shows the applied selection, not the cancelled one", async ($, on) => {
  engine(on);
  await start($);
  await runSnippets($);
  const first = await $.ui.mount({ ...BAND, surface: "terminal" });
  await toggle($, first, "push.md");
  await first.press({ key: "close" });
  await first.unmount();

  await runSnippets($);
  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect((await ui.find({ key: "push.md" }))?.text).toMatch(/^\[ \]/);
  await ui.unmount();
});

test("toggling keeps the menu open, so several snippets can be picked before Enter", async ($, on) => {
  engine(on);
  await start($);
  await runSnippets($);
  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  await toggle($, ui, "push.md");
  await toggle($, ui, "lean.md");

  expect(await ui.find({ key: "orchestrate.md" }), "a toggle never closes the menu").toBeDefined();
  expect((await ui.find({ key: "push.md" }))?.text).toMatch(/^\[x\]/);
  expect((await ui.find({ key: "lean.md" }))?.text).toMatch(/^\[x\]/);
  await ui.unmount();
});

test("the menu draws its toggle, preview and close buttons hidden", async ($, on) => {
  engine(on);
  await start($);
  await runSnippets($);

  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect((await ui.find({ type: "Box", key: "hidden" }))?.props.display).toBe("none");
  await ui.unmount();
});

test("the ring walking onto a hidden button wraps around the rows instead", async ($, on) => {
  engine(on);
  await start($);
  await runSnippets($);
  await focusBand($, "diagnose.md");
  await focusBand($, "toggle");

  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  await ui.press({ key: "preview" });
  expect(
    (await ui.find({ type: "Text", text: /^You orchestrate\.$/ }))?.text,
    "past the last row comes the first one",
  ).toBe("You orchestrate.");
  await ui.unmount();
});

test("toggled snippets wrap the message: prepends by order, the text, then appends by order", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["push.md", "lean.md", "diagnose.md", "orchestrate.md"]);

  const sent = await $.prompt.submit(typed("Why does it 404?"));

  expect(sent).toEqual(
    expect.objectContaining({
      text: [
        "You orchestrate.",
        "Keep context lean.",
        "Why does it 404?",
        "Push once.",
        "Do not change code.",
      ].join("\n\n"),
    }),
  );
});

test("toggling a snippet twice turns it back off", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["diagnose.md", "diagnose.md"]);

  const sent = await $.prompt.submit(typed("untouched"));

  expect(sent).toEqual(expect.objectContaining({ text: "untouched" }));
});

test("toggles reset after a send, so a snippet applies to one message only", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["diagnose.md"]);

  await $.prompt.submit(typed("first"));
  const second = await $.prompt.submit(typed("second"));

  expect(second).toEqual(expect.objectContaining({ text: "second" }));
});

test("a slash command is sent untouched and keeps the toggles for the next real message", async ($, on) => {
  engine(on);
  await start($);
  await choose($, ["diagnose.md"]);

  const command = await $.prompt.submit({
    ...typed("/review-pr 123"),
    command: { name: "review-pr", args: "123" },
  });
  const message = await $.prompt.submit(typed("Why?"));

  // The engine refuses a rewrite of a slash command line, so none is attempted.
  expect(command).toEqual(expect.objectContaining({ text: "/review-pr 123" }));
  expect(message).toEqual(expect.objectContaining({ text: "Why?\n\nDo not change code." }));
});

test("the hint line names ctrl+\\ snippets, then the snippets the next message gets", async ($, on) => {
  engine(on);
  await start($);
  expect(await hintLine($)).toBe("? for shortcuts · ctrl+\\ snippets");

  await choose($, ["push.md", "lean.md"]);
  expect(await hintLine($)).toBe("? for shortcuts · ctrl+\\ snippets: Lean · Push");

  await $.prompt.submit(typed("go"));
  expect(await hintLine($)).toBe("? for shortcuts · ctrl+\\ snippets");
});

test("outside the terminal the hint line has no key name, and no hint while no snippet is on", async ($, on) => {
  engine(on);
  await start($);
  expect(await hintLine($, "desktop")).toBe("? for shortcuts");

  await choose($, ["push.md"]);
  expect(await hintLine($, "desktop")).toBe("? for shortcuts · snippets: Push");
});

test("preview shows the body of the focused snippet under the list", async ($, on) => {
  engine(on);
  await start($);
  await runSnippets($);
  await focusBand($, "push.md");

  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  await ui.press({ key: "preview" });

  expect((await ui.find({ type: "Text", text: /^Push once\.$/ }))?.text).toBe("Push once.");
  await ui.unmount();
});
