import "server-only";

import { join } from "node:path";
import { createCanvas, DOMMatrix, ImageData, Path2D, type Canvas } from "@napi-rs/canvas";
import { loadServerPdfJs } from "@/lib/pdf/server-pdfjs";

/**
 * Opening a PDF on the server to draw its pages, set up the one way that works
 * in Node. Owner ingestion found each of these the hard way; notebook marking,
 * Tutor's neighbouring pages and card making drew pages without them, and every
 * glyph of an embedded font came out as an empty box (29 Nov 2026).
 */

/**
 * The browser drawing types pdf.js expects to find on its own.
 *
 * pdf.js draws a glyph by building its outline as a `Path2D` and handing it to
 * `ctx.fill(path)`. It reaches for `Path2D` globally, because in a browser it
 * is simply there -- and in Node it is not, so every text-bearing page failed
 * with "Value is none of these types `String`, `Path`" from the canvas
 * binding, which was being handed something that was not its own Path2D.
 *
 * `??=` so a real DOM, if one is ever present, keeps its own implementations.
 */
function installCanvasGlobals() {
  const globals = globalThis as Record<string, unknown>;
  globals.Path2D ??= Path2D;
  globals.DOMMatrix ??= DOMMatrix;
  globals.ImageData ??= ImageData;
}

export async function loadPdfJsForDrawing() {
  installCanvasGlobals();
  return loadServerPdfJs();
}

/**
 * Where pdf.js finds its image decoders.
 *
 * Pearson's papers draw their diagrams as JBIG2 images, and pdf.js decodes
 * those with a WebAssembly module it loads from `wasmUrl`. Without one it logs
 * "JBig2 failed to initialize", skips the image and carries on -- so every
 * Edexcel question rendered with its graphs and shapes silently missing. In
 * Node the URL is read with `fs`, so it is a directory path, and pdf.js insists
 * on the trailing slash whatever the platform's separator.
 *
 * Resolved from the working directory rather than the module, because webpack
 * bundles pdf.js and its own location is no guide to where the package is.
 */
const PDF_WASM_URL = `${join(process.cwd(), "node_modules", "pdfjs-dist", "wasm")}/`;

/**
 * Every canvas pdf.js makes, from the same binding this file draws with.
 *
 * pdf.js polyfills `Path2D` from its own `require("@napi-rs/canvas")` and this
 * file imports the package through the bundler, so the two can be different
 * classes of the same name. Whichever wins `globalThis`, the other side's
 * native `clip` is then handed a foreign object and throws "Value is none of
 * these types `String`, `Path`".
 *
 * Installing the globals above fixed the pages drawn here directly. It could
 * not fix a tiling pattern, which pdf.js renders into a canvas of its own
 * making: every map on AQA Geography 8035/3 threw, which failed the paper's
 * render stage, and all 24 of its extracted questions were lost before the
 * write. Handing pdf.js this factory leaves one binding in play.
 */
class ServerCanvasFactory {
  create(width: number, height: number) {
    if (width <= 0 || height <= 0) throw new Error("Invalid canvas size");
    const canvas = createCanvas(Math.ceil(width), Math.ceil(height));
    return { canvas, context: canvas.getContext("2d") };
  }

  reset(entry: { canvas: Canvas | null }, width: number, height: number) {
    if (!entry.canvas) throw new Error("Canvas is not specified");
    if (width <= 0 || height <= 0) throw new Error("Invalid canvas size");
    entry.canvas.width = width;
    entry.canvas.height = height;
  }

  destroy(entry: { canvas: Canvas | null; context: unknown }) {
    if (!entry.canvas) throw new Error("Canvas is not specified");
    entry.canvas.width = 0;
    entry.canvas.height = 0;
    entry.canvas = null;
    entry.context = null;
  }
}

/**
 * What to hand `getDocument` for a PDF whose pages will be drawn.
 *
 * Font faces stay disabled, which is pdf.js's own default in Node: with them
 * on it names each embedded font for the canvas to look up, the canvas has no
 * such font, and every letter is drawn as a box. Disabled, it draws each glyph
 * from its outline.
 */
export function drawablePdfSource(bytes: Buffer) {
  return {
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    wasmUrl: PDF_WASM_URL,
    CanvasFactory: ServerCanvasFactory,
  };
}
