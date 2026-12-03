const WORKER_TIMEOUT_MS = 10_000;

export interface RunResult {
  output: string;
  error: string | null;
  hint?: string | null;
}

export type PlaygroundLanguage = "python" | "javascript" | "c" | "asm";
export type WorkerLanguage = Exclude<PlaygroundLanguage, "python">;

// Worker singleton cache per language. Python uses the shared page runtime
// (lib/python/runtime.ts) instead.
let jsWorker: Worker | null = null;
let cWorker: Worker | null = null;
let asmWorker: Worker | null = null;

function getWorker(language: WorkerLanguage): Worker {
  switch (language) {
    case "javascript":
      jsWorker ??= new Worker("/workers/js-runner.js");
      return jsWorker;
    case "c":
      cWorker ??= new Worker("/workers/cpp-runner.js");
      return cWorker;
    case "asm":
      // SAFETY: new URL() is resolved by webpack at build time for worker bundling.
      asmWorker ??= new Worker(new URL("../_workers/asm.worker.ts", import.meta.url));
      return asmWorker;
    default: {
      const _exhaustive: never = language;
      throw new Error(`Unhandled language: ${String(_exhaustive)}`);
    }
  }
}

function invalidateWorker(language: WorkerLanguage): void {
  switch (language) {
    case "javascript":
      jsWorker = null;
      break;
    case "c":
      cWorker = null;
      break;
    case "asm":
      asmWorker = null;
      break;
    default: {
      const _exhaustive: never = language;
      throw new Error(`Unhandled language: ${String(_exhaustive)}`);
    }
  }
}

export function runInWorker(language: WorkerLanguage, code: string): Promise<RunResult> {
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    const worker = getWorker(language);
    let timedOut = false;

    const handler = (e: MessageEvent<{ id: string; output: string; error: string | null }>) => {
      if (e.data.id !== id) return;
      if (timedOut) return;
      clearTimeout(timer);
      worker.removeEventListener("message", handler);
      resolve({ output: e.data.output, error: e.data.error });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      worker.removeEventListener("message", handler);
      worker.terminate();
      invalidateWorker(language);
      resolve({ output: "", error: "Timeout : exécution interrompue après 10 secondes." });
    }, WORKER_TIMEOUT_MS);

    worker.addEventListener("message", handler);
    worker.postMessage({ id, code });
  });
}

export function normalizeOutput(s: string): string {
  return s.trim().replace(/\r\n/g, "\n");
}

/**
 * Strips internal call stack frames so learners only see their own lines.
 * Python arrives clean from public/workers/py-harness.js; JS strips eval frames.
 */
export function cleanError(error: string, lang: PlaygroundLanguage): string {
  if (lang === "python") return error.trim();
  const cleaned = error
    .split("\n")
    .filter((l) => !/^\s+at (eval|<anonymous>|Function)/.test(l))
    .join("\n")
    .trim();
  return cleaned || error;
}
