// An RGB Studio effect rendered in a worker of its own (studio.worker.ts),
// ended after a time limit so an effect stuck in a loop cannot hang the app.

import type { StudioFrame } from "../../model/lighting/studio";
import type { StudioJob } from "./studio.worker";

const LIMIT_MS = 4000;

export function renderInWorker(job: StudioJob): Promise<StudioFrame[]> {
  if (typeof Worker === "undefined") return Promise.reject(new Error("This browser cannot draw the effect: it runs no workers."));
  const worker = new Worker(new URL("./studio.worker.ts", import.meta.url), { type: "module" });
  return new Promise<StudioFrame[]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The effect took too long to draw.")), LIMIT_MS);
    worker.onmessage = (event: MessageEvent<{ frames?: StudioFrame[]; error?: string }>) => {
      clearTimeout(timer);
      if (event.data.frames) resolve(event.data.frames);
      else reject(new Error(event.data.error ?? "The effect failed."));
    };
    worker.onerror = (event) => {
      clearTimeout(timer);
      reject(new Error(event.message || "The effect failed."));
    };
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}
