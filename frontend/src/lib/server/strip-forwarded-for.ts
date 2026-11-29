/** Node only. See src/instrumentation.ts. */
import { Server, type IncomingMessage } from "node:http";

const PATCHED = Symbol.for("caseflow.strip-forwarded-for");

export function stripClientForwardedFor(): void {
  const prototype = Server.prototype as Server & { [PATCHED]?: boolean };
  if (prototype[PATCHED]) return;
  prototype[PATCHED] = true;

  const emit = prototype.emit as (this: Server, event: string, ...args: unknown[]) => boolean;
  prototype.emit = function (this: Server, event: string, ...args: unknown[]) {
    if (event === "request" || event === "upgrade") {
      delete (args[0] as IncomingMessage).headers["x-forwarded-for"];
    }
    return emit.call(this, event, ...args);
  } as Server["emit"];
}
