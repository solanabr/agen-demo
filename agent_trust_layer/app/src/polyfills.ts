// MUST be the first import in the app entry.
//
// ES module `import`s are hoisted and evaluated in source order before any
// imperative statement in the importing module. Setting Buffer/global here — in
// a dedicated module imported before any `@solana/*` package — guarantees the
// polyfill is in place when those modules' bodies run. (@solana/spl-token and
// @solana/web3.js reference the Node `Buffer` global at module-eval time.)
import { Buffer } from "buffer";

const g = globalThis as typeof globalThis & {
  Buffer?: typeof Buffer;
  global?: typeof globalThis;
};

if (!g.Buffer) g.Buffer = Buffer;
if (!g.global) g.global = globalThis;
