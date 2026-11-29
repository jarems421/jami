import "server-only";

/**
 * pdf.js on the server, with its worker guaranteed to be in the same bundle.
 * Every server-side read of a PDF goes through this.
 *
 * With no real worker available pdfjs falls back to a "fake worker" on the
 * main thread, which it sets up by dynamically importing its own worker
 * module. Webpack rewrites that import to a chunk path, and if nothing else in
 * the bundle references the worker the chunk is never emitted -- so the import
 * fails at runtime, in production only, with "Setting up fake worker failed:
 * Cannot find module .next/server/chunks/pdf.worker.mjs".
 *
 * Importing it here alongside the main module is what makes webpack emit it,
 * and loading it sets the global pdfjs looks for before importing anything.
 * Only owner ingestion did this at first, so in production every student PDF
 * read on the server -- source indexing, card making, page rendering -- failed
 * to open, while every local run passed (29 Nov 2026).
 */
export async function loadServerPdfJs() {
  const [pdfjs] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs").catch(() => null),
  ]);
  return pdfjs;
}
