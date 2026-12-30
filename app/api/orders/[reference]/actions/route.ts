import { requestWorkspace } from "@/lib/workspace";
import { businessDate } from "@/lib/config";
import { jsonBody, respond, type ReferenceContext } from "@/lib/http";
import { normalizeReference, parseAction } from "@/lib/validation";
import { applyAction } from "@/lib/workflow";

export function POST(request: Request, context: ReferenceContext) {
  return respond(async () => {
    const reference = normalizeReference((await context.params).reference);
    return applyAction(reference, parseAction(await jsonBody(request)), businessDate(), requestWorkspace(request));
  });
}
