import { importDump, importMarkdown, readZip, type CortexDump } from "@/lib/portability";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Import a Cortex export (.json / .zip) or Markdown notes (.md, or a .zip of a vault). */
export const POST = route(async (req) => {
  const form = await req.formData();
  const files = form.getAll("file").filter((f): f is File => typeof f !== "string");
  if (!files.length) return json({ error: "Attach at least one file" }, { status: 400 });
  const result = { regions: 0, neurons: 0, synapses: 0 };
  const markdown: Array<{ path: string; content: string }> = [];
  for (const f of files) {
    const name = f.name.toLowerCase();
    const data = new Uint8Array(await f.arrayBuffer());
    if (name.endsWith(".json")) {
      const r = await importDump(JSON.parse(new TextDecoder().decode(data)) as CortexDump);
      result.regions += r.regions;
      result.neurons += r.neurons;
      result.synapses += r.synapses;
    } else if (name.endsWith(".zip")) {
      const entries = readZip(data);
      const dumpFile = entries.find((e) => e.path.endsWith("cortex.json"));
      if (dumpFile) {
        const r = await importDump(JSON.parse(dumpFile.content) as CortexDump);
        result.regions += r.regions;
        result.neurons += r.neurons;
        result.synapses += r.synapses;
      } else markdown.push(...entries);
    } else if (name.endsWith(".md") || name.endsWith(".markdown") || name.endsWith(".txt")) {
      markdown.push({ path: f.name, content: new TextDecoder().decode(data) });
    }
  }
  if (markdown.length) {
    const r = await importMarkdown(markdown);
    result.neurons += r.neurons;
    result.synapses += r.synapses;
  }
  return json(result);
});
