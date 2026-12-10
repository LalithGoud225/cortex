import { explain } from "@/lib/retrieval";
import { route, textStream, type Params } from "@/lib/http";

export const dynamic = "force-dynamic";

/** "Explain this to me": streamed Markdown built from your notes and their neighbours. */
export const POST = route(async (_req, { params }: Params<{ id: string }>) => textStream(explain((await params).id)));
