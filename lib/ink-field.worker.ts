// Runs the ink backdrop's field engine (ink-field.ts) off the page's main
// thread, drawing to canvases transferred as OffscreenCanvas.
import { createInkField, type FieldEvent, type FieldMessage } from "./ink-field";

type WorkerScope = {
  postMessage: (message: FieldEvent) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent<FieldMessage>) => void) => void;
  requestAnimationFrame?: (callback: (now: number) => void) => number;
  cancelAnimationFrame?: (handle: number) => void;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (handle: number) => void;
  close: () => void;
};

const scope = self as unknown as WorkerScope;

// Workers have requestAnimationFrame in current browsers; a timer stands in
// where they do not.
const scheduler = scope.requestAnimationFrame
  ? {
      request: (callback: (now: number) => void) => scope.requestAnimationFrame!(callback),
      cancel: (handle: number) => scope.cancelAnimationFrame?.(handle)
    }
  : {
      request: (callback: (now: number) => void) =>
        scope.setTimeout(() => callback(performance.now()), 16),
      cancel: (handle: number) => scope.clearTimeout(handle)
    };

const field = createInkField((event) => scope.postMessage(event), scheduler, {
  set: (fn, ms) => scope.setTimeout(fn, ms),
  clear: (handle) => scope.clearTimeout(handle)
});

scope.addEventListener("message", (event) => {
  field.handle(event.data);
  if (event.data.type === "dispose") scope.close();
});
