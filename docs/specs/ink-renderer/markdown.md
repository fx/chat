# Ink Renderer — Terminal Markdown

Part of the [ink-renderer spec](./index.md). The markdown layout itself — blocks, inline, tables,
images in text, streaming cost — is owned by [chat-lines § markdown](../chat-lines/markdown.md);
this document owns how the Ink renderer uses it.

- The line viewport takes a **markdown layout** slot and MUST use chat-lines' dependency-free
  default unless the host passes its own.
- The same layout MUST be exported as an element, `TerminalMarkdown`, for the element-based markdown
  slot of the inline transcript: it lays out to its box's measured width (the terminal's width until
  the first layout pass, or an explicit `width`) and strips controls from the source first. That
  slot's default stays plain; a host opts in by injecting `TerminalMarkdown`.
