import type { EdgeType, NodeKind } from "./types";

/**
 * The demo brain: a realistic knowledge graph for a backend/cloud engineer,
 * so Cortex is alive on first launch and the marketing demo has substance.
 */

export const SEED_REGIONS = [
  {
    id: "cloud-aws",
    name: "Cloud & AWS",
    description: "AWS services, infrastructure, networking, IAM, serverless and cost.",
    keywords: ["aws", "lambda", "s3", "iam", "vpc", "dynamodb", "cloudwatch", "ecs", "eks", "sqs", "sns", "eventbridge", "cloudformation", "cdk", "terraform", "rds", "aoss", "serverless", "kms"],
  },
  {
    id: "ai-llms",
    name: "AI & LLMs",
    description: "Large language models, prompting, RAG, embeddings, agents and AI tooling.",
    keywords: ["llm", "claude", "prompt", "rag", "embedding", "token", "agent", "mcp", "model", "fine-tuning", "inference", "vector", "graphrag", "copilot", "context window"],
  },
  {
    id: "java-backend",
    name: "Java & Backend",
    description: "Java, Spring Boot, JVM internals, APIs, concurrency and backend design.",
    keywords: ["java", "spring", "jvm", "gc", "thread", "jpa", "hibernate", "rest", "api", "maven", "gradle", "kotlin", "microservice", "virtual threads", "completablefuture"],
  },
  {
    id: "data-search",
    name: "Data & Search",
    description: "Databases, search engines, indexing, data modelling and pipelines.",
    keywords: ["opensearch", "elasticsearch", "index", "shard", "query", "postgres", "sql", "bm25", "kafka", "schema", "partition", "replica", "mapping", "analyzer"],
  },
  {
    id: "personal-life",
    name: "Personal / Life",
    description: "Driving, health, habits, finance, learning how to learn.",
    keywords: ["driving", "health", "habit", "sleep", "finance", "budget", "exercise", "reading", "learning", "family", "travel", "car"],
  },
] as const;

export interface SeedNeuron {
  key: string;
  region: (typeof SEED_REGIONS)[number]["id"];
  title: string;
  kind: NodeKind;
  tags: string[];
  summary: string;
  body: string;
  /** days since created */
  age: number;
  /** [reviewCount, daysSinceLastReview | null, confidence] */
  memory: [number, number | null, number];
  source?: string;
}

export const SEED_NEURONS: SeedNeuron[] = [
  /* ───────────── Cloud & AWS ───────────── */
  {
    key: "aoss",
    region: "cloud-aws",
    title: "OpenSearch Serverless (AOSS) basics",
    kind: "concept",
    tags: ["aoss", "opensearch", "serverless"],
    summary: "AOSS is the serverless flavour of Amazon OpenSearch: collections instead of domains, capacity billed in OCUs, and security via encryption, network and data-access policies.",
    body: `- **Collections** replace domains. Types: *search*, *time series*, *vector search*.
- Capacity is measured in **OCUs** (OpenSearch Compute Units); indexing and search scale separately.
- Minimum bill: OCUs never scale to zero for a collection group, so idle dev collections still cost money.
- Security is three policy types: **encryption** (required before creating a collection), **network** (public/VPC), **data access** (IAM principals → index permissions).
- No cluster/node APIs, no custom plugins, many \`_cluster\` and \`_cat\` APIs are unavailable.`,
    age: 74,
    memory: [4, 9, 0.8],
  },
  {
    key: "aoss-migration",
    region: "cloud-aws",
    title: "AOSS migration checklist (managed → serverless)",
    kind: "lesson",
    tags: ["aoss", "migration", "opensearch"],
    summary: "Moving from a managed OpenSearch domain to AOSS: audit unsupported APIs first, recreate index templates, reindex via a pipeline (not snapshot restore), and rewrite access control as data-access policies.",
    body: `What actually bit us during the AOSS migration:

1. **Snapshots can't be restored into AOSS.** Reindex through OpenSearch Ingestion (OSIS) or a custom scroll → bulk job.
2. **Unsupported APIs**: \`_cluster/settings\`, index-level \`refresh_interval\` tweaks, custom analyzers via plugins. Grep the codebase for them *before* starting.
3. **Document IDs**: time-series collections don't support custom \`_id\` on index requests — upserts broke. Use a *search* collection when you need idempotent writes.
4. **Index templates** must be recreated; mappings are not copied.
5. Data-access policies replace fine-grained access control — map every role explicitly.
6. Bulk requests are throttled differently; keep batches ≤ 10 MB and back off on 429.

Cut-over plan: dual-write for 48 h, compare counts per index, then flip reads.`,
    age: 41,
    memory: [3, 5, 0.75],
  },
  {
    key: "aoss-ocu",
    region: "cloud-aws",
    title: "AOSS cost model: OCUs and the redundancy floor",
    kind: "lesson",
    tags: ["aoss", "cost", "ocu"],
    summary: "Each AOSS account starts at a floor of OCUs for indexing and search (with redundancy enabled), so many small collections should share one encryption key to share capacity.",
    body: `- Collections that share the same **KMS key** share an OCU pool. Different keys → separate pools → separate minimum bill.
- Disabling **standby replicas** halves the floor — fine for dev, never for prod.
- Set \`maxIndexingCapacityInOCU\` / \`maxSearchCapacityInOCU\` account limits so a bad query can't scale cost unbounded.
- Watch \`SearchOCU\` and \`IndexingOCU\` CloudWatch metrics; alarms on sustained max.`,
    age: 38,
    memory: [2, 16, 0.6],
  },
  {
    key: "dynamo-gsi",
    region: "cloud-aws",
    title: "DynamoDB Global Secondary Indexes (GSI)",
    kind: "concept",
    tags: ["dynamodb", "gsi", "data-modeling"],
    summary: "A GSI lets you query a DynamoDB table on a different partition/sort key. It is eventually consistent, has its own throughput, and can be added after table creation.",
    body: `- Different partition key *and* sort key from the base table.
- **Eventually consistent only** — no strongly consistent reads on a GSI.
- Has its own provisioned capacity; a throttled GSI **back-pressures writes** on the base table.
- Projection: \`KEYS_ONLY\`, \`INCLUDE\`, \`ALL\` — project only what the access pattern needs.
- Sparse indexes: items without the GSI key aren't indexed → cheap "status = OPEN" queries.
- Up to 20 GSIs per table (soft limit).`,
    age: 96,
    memory: [5, 30, 0.85],
  },
  {
    key: "dynamo-single-table",
    region: "cloud-aws",
    title: "DynamoDB single-table design",
    kind: "concept",
    tags: ["dynamodb", "data-modeling"],
    summary: "Model every entity in one table with generic PK/SK attributes and overloaded GSIs, designed backwards from access patterns.",
    body: `Start from the list of access patterns, not entities.

\`\`\`
PK              SK                    GSI1PK          GSI1SK
USER#42         PROFILE               EMAIL#a@b.com   USER#42
USER#42         ORDER#2024-05-01#9    ORDER#9         STATUS#SHIPPED
\`\`\`

Pros: one round trip for related items. Cons: harder ad-hoc analytics → stream to S3/Athena for that.`,
    age: 90,
    memory: [3, 44, 0.6],
  },
  {
    key: "dynamo-hot-partition",
    region: "cloud-aws",
    title: "Fix: DynamoDB throttling from a hot partition",
    kind: "fix",
    tags: ["dynamodb", "throttling", "incident"],
    summary: "Writes were throttled despite spare table capacity because one partition key (a tenant id) took most of the traffic; write sharding the key fixed it.",
    body: `Symptom: \`ProvisionedThroughputExceededException\` while the table showed 30% utilisation.

Root cause: one big tenant → one partition key → one partition (1,000 WCU / 3,000 RCU per partition).

Fix: suffix the key with a shard number \`TENANT#7#3\` (0–9) on write, scatter-gather on read. Adaptive capacity helped but did not save us.`,
    age: 62,
    memory: [2, 28, 0.55],
  },
  {
    key: "lambda-cold-start",
    region: "cloud-aws",
    title: "Lambda cold starts and how to tame them",
    kind: "concept",
    tags: ["lambda", "performance", "serverless"],
    summary: "Cold starts come from creating a new execution environment; Java is hit hardest. SnapStart, smaller packages and provisioned concurrency reduce them.",
    body: `- Init phase runs outside the handler: keep SDK clients static so warm invocations reuse them.
- **Java**: use **SnapStart** (restores a snapshot of the initialised JVM) — cold start from ~4 s to ~400 ms in our service.
- Avoid VPC-attached Lambdas unless needed (much better now with Hyperplane ENIs, but still adds init).
- Provisioned concurrency for latency-critical paths; it costs money even when idle.`,
    age: 120,
    memory: [6, 12, 0.9],
  },
  {
    key: "iam-policy-eval",
    region: "cloud-aws",
    title: "IAM policy evaluation logic",
    kind: "concept",
    tags: ["iam", "security"],
    summary: "Explicit deny wins, then an allow is required from every applicable policy type (SCPs, boundaries, session policies, identity or resource policies).",
    body: `Order of evaluation:

1. Explicit **Deny** anywhere → deny.
2. Organizations **SCP** must allow.
3. Resource-based policy allow can grant access on its own (same account).
4. **Permissions boundary** must allow.
5. Session policy must allow.
6. Identity-based policy must allow.

Default is implicit deny. Use the IAM policy simulator to test.`,
    age: 110,
    memory: [3, 60, 0.6],
  },
  {
    key: "sqs-dlq",
    region: "cloud-aws",
    title: "SQS dead-letter queues and visibility timeout",
    kind: "concept",
    tags: ["sqs", "messaging", "reliability"],
    summary: "Set the visibility timeout to ~6× the consumer's processing time and route poison messages to a DLQ after maxReceiveCount attempts.",
    body: `- Visibility timeout too short → duplicate processing. For Lambda consumers set it to ≥ 6× the function timeout.
- \`maxReceiveCount\` 3–5, then DLQ. Alarm on DLQ depth > 0.
- Use **redrive** to move messages back after a fix.
- FIFO queues: DLQ must also be FIFO.`,
    age: 55,
    memory: [2, 40, 0.5],
  },
  {
    key: "eventbridge",
    region: "cloud-aws",
    title: "EventBridge vs SQS for async enrichment",
    kind: "lesson",
    tags: ["eventbridge", "sqs", "architecture"],
    summary: "EventBridge is for routing events to many targets by content; SQS is for buffering work for one consumer. For a single enrichment worker, SQS is simpler and gives retries + DLQ.",
    body: `Rule of thumb:
- **EventBridge**: fan-out, content-based routing, cross-account buses, schedules.
- **SQS**: one consumer group, backpressure, batching, DLQ.

Common combo: EventBridge rule → SQS queue → Lambda worker.`,
    age: 20,
    memory: [1, 20, 0.5],
  },
  {
    key: "vpc-endpoints",
    region: "cloud-aws",
    title: "VPC endpoints to cut NAT costs",
    kind: "fix",
    tags: ["vpc", "networking", "cost"],
    summary: "S3 and DynamoDB gateway endpoints are free and keep traffic off the NAT gateway, which charges per GB processed.",
    body: `Our NAT bill was mostly S3 traffic from ECS tasks in private subnets.

- **Gateway endpoints** (S3, DynamoDB): free, route-table based.
- **Interface endpoints** (everything else): hourly + per GB, but still cheaper than NAT for heavy traffic.

Saved ~60% of the networking bill in one afternoon.`,
    age: 33,
    memory: [1, 33, 0.6],
  },
  {
    key: "cdk",
    region: "cloud-aws",
    title: "AWS CDK constructs: L1 vs L2 vs L3",
    kind: "concept",
    tags: ["cdk", "iac"],
    summary: "L1 constructs map 1:1 to CloudFormation, L2 add sensible defaults and helper methods, L3 (patterns) wire several resources together.",
    body: `Prefer L2. Drop to L1 via \`node.defaultChild\` escape hatches for properties L2 doesn't expose. Write your own L3 for repeated team patterns (e.g. "queue + DLQ + alarm").`,
    age: 140,
    memory: [2, 95, 0.5],
  },
  {
    key: "s3-consistency",
    region: "cloud-aws",
    title: "S3 is strongly consistent (since Dec 2020)",
    kind: "concept",
    tags: ["s3", "consistency"],
    summary: "S3 provides strong read-after-write consistency for PUTs and DELETEs of objects and for list operations, at no extra cost.",
    body: `Old advice about "eventual consistency for overwrite PUTs" is obsolete. Still not transactional across objects — use conditional writes (\`If-None-Match\`) for create-if-absent.`,
    age: 160,
    memory: [1, 150, 0.7],
  },

  /* ───────────── AI & LLMs ───────────── */
  {
    key: "rag",
    region: "ai-llms",
    title: "Retrieval-augmented generation (RAG)",
    kind: "concept",
    tags: ["rag", "llm", "retrieval"],
    summary: "RAG retrieves relevant documents at query time and puts them in the prompt, so the model answers from your data with citations instead of from memory.",
    body: `Pipeline: chunk → embed → store → retrieve top-k → (rerank) → prompt with sources → answer with citations.

Failure modes:
- bad chunking (answers split across chunks),
- retrieval misses for multi-hop questions,
- the model ignoring context — tell it to answer *only* from sources and to say when they're insufficient.`,
    age: 85,
    memory: [5, 6, 0.85],
  },
  {
    key: "graphrag",
    region: "ai-llms",
    title: "GraphRAG: retrieval over a knowledge graph",
    kind: "concept",
    tags: ["graphrag", "rag", "knowledge-graph"],
    summary: "GraphRAG builds a graph of entities and relationships and retrieves by walking it, which answers questions that span many connected facts better than plain chunk search.",
    body: `Plain vector RAG finds chunks that *look like* the question. Questions like "what do all my AWS incidents have in common?" need facts that are **connected**, not similar.

GraphRAG approach:
1. Extract entities/relations into a graph.
2. Find entry nodes (vector + keyword search).
3. Expand 1–2 hops along edges.
4. Summarise communities for global questions.

This is how Cortex answers "Ask your brain".`,
    age: 30,
    memory: [2, 4, 0.7],
    source: "https://www.microsoft.com/en-us/research/project/graphrag/",
  },
  {
    key: "embeddings",
    region: "ai-llms",
    title: "Embeddings and cosine similarity",
    kind: "concept",
    tags: ["embedding", "vector-search"],
    summary: "An embedding maps text to a vector so that similar meanings are close; cosine similarity measures the angle between vectors.",
    body: `- Normalise vectors → cosine = dot product.
- Same model for documents and queries; never mix spaces.
- pgvector: \`<=>\` is cosine distance, \`<->\` L2, \`<#>\` negative inner product.
- HNSW index for > ~100k vectors; exact scan is fine below that.`,
    age: 80,
    memory: [4, 18, 0.8],
  },
  {
    key: "prompt-caching",
    region: "ai-llms",
    title: "Prompt caching cuts LLM cost and latency",
    kind: "lesson",
    tags: ["prompt-caching", "cost", "claude"],
    summary: "Caching is a prefix match: keep the stable parts (system prompt, tools, big documents) first and volatile parts last, and cached reads cost about a tenth of normal input.",
    body: `- Order: tools → system → messages. Any byte change invalidates everything after it.
- Don't put timestamps or request ids in the system prompt.
- Verify with \`usage.cache_read_input_tokens\` — if it's 0 on repeat calls, something is invalidating the prefix.`,
    age: 26,
    memory: [2, 10, 0.7],
  },
  {
    key: "mcp",
    region: "ai-llms",
    title: "Model Context Protocol (MCP)",
    kind: "concept",
    tags: ["mcp", "agents", "tools"],
    summary: "MCP is an open protocol that lets AI assistants (Claude Code, Copilot, Codex…) call external tools and read resources through a standard server interface.",
    body: `- A server exposes **tools** (actions), **resources** (readable data) and **prompts**.
- Transports: stdio for local tools, streamable HTTP for remote ones.
- Cortex ships an MCP server so your coding assistant can search, ask and capture into your brain from the terminal.`,
    age: 14,
    memory: [1, 3, 0.6],
  },
  {
    key: "agents",
    region: "ai-llms",
    title: "When to build an agent (and when not to)",
    kind: "lesson",
    tags: ["agents", "llm", "architecture"],
    summary: "Use a single call or a fixed workflow unless the task is open-ended, valuable, within the model's ability, and errors are recoverable — only then reach for an agent loop.",
    body: `Checklist: complexity (hard to specify up front?), value (worth the cost?), viability (model good at it?), cost of error (can we catch and recover?). Any "no" → simpler tier.`,
    age: 22,
    memory: [1, 22, 0.55],
  },
  {
    key: "chunking",
    region: "ai-llms",
    title: "Chunking strategies for RAG",
    kind: "note",
    tags: ["rag", "chunking"],
    summary: "Chunk by document structure (headings, paragraphs) with modest overlap; tiny chunks lose context, huge chunks dilute similarity.",
    body: `- Structural chunking > fixed token windows.
- 300–800 tokens with 10–15% overlap is a sane default.
- Store the parent section/title with each chunk ("contextual retrieval") — big recall boost.`,
    age: 70,
    memory: [1, 70, 0.4],
  },
  {
    key: "hallucination",
    region: "ai-llms",
    title: "Reducing hallucinations in production",
    kind: "lesson",
    tags: ["llm", "quality", "evals"],
    summary: "Ground answers in retrieved sources, require citations, allow 'I don't know', and measure with an eval set before and after every prompt change.",
    body: `What worked for us: citations required + refusal allowed + a 50-question eval run in CI. Prompt tweaks without an eval are vibes.`,
    age: 48,
    memory: [2, 25, 0.6],
  },
  {
    key: "claude-code",
    region: "ai-llms",
    title: "Claude Code workflow tips",
    kind: "note",
    tags: ["claude-code", "productivity", "tools"],
    summary: "Keep a CLAUDE.md with project conventions, ask for a plan before large changes, and let it run tests itself so it can iterate on failures.",
    body: `- CLAUDE.md: build/test commands, code style, gotchas.
- Plan mode for anything multi-file.
- Give it the failing test, not a description of the bug.
- MCP servers extend it (e.g. Cortex for personal knowledge).`,
    age: 9,
    memory: [1, 2, 0.7],
  },
  {
    key: "context-window",
    region: "ai-llms",
    title: "Context windows and tokens",
    kind: "concept",
    tags: ["llm", "tokens"],
    summary: "The context window is the total tokens a model can attend to per request (prompt + output). Long context is powerful but costs more and can dilute attention.",
    body: `- ~4 characters per token for English, code is denser.
- Put the most important instructions at the start and the question at the end of long prompts.
- Compaction/summarisation keeps long conversations within budget.`,
    age: 100,
    memory: [3, 50, 0.7],
  },

  /* ───────────── Java & Backend ───────────── */
  {
    key: "virtual-threads",
    region: "java-backend",
    title: "Java virtual threads (Project Loom)",
    kind: "concept",
    tags: ["java", "concurrency", "virtual-threads"],
    summary: "Virtual threads are cheap JVM-managed threads that unmount from carrier threads while blocked, so thread-per-request code scales without reactive frameworks.",
    body: `\`\`\`java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    IntStream.range(0, 10_000).forEach(i -> executor.submit(() -> callService(i)));
}
\`\`\`

Gotchas:
- **Pinning**: blocking inside \`synchronized\` pinned the carrier before JDK 24 — prefer \`ReentrantLock\` on older JDKs.
- Don't pool virtual threads; create one per task.
- ThreadLocals multiply memory — consider ScopedValue.
- Spring Boot: \`spring.threads.virtual.enabled=true\`.`,
    age: 58,
    memory: [3, 8, 0.75],
  },
  {
    key: "completable-future",
    region: "java-backend",
    title: "CompletableFuture composition",
    kind: "snippet",
    tags: ["java", "concurrency", "async"],
    summary: "Use thenCompose for dependent async calls, thenCombine/allOf for parallel ones, and always pass your own executor for blocking work.",
    body: `\`\`\`java
var user  = supplyAsync(() -> users.find(id), ioPool);
var limits = supplyAsync(() -> limits.find(id), ioPool);
return user.thenCombine(limits, Profile::new)
           .orTimeout(2, SECONDS)
           .exceptionally(ex -> Profile.fallback(id));
\`\`\`
Default \`commonPool\` is sized for CPU work; blocking I/O there starves everything.`,
    age: 130,
    memory: [2, 75, 0.5],
  },
  {
    key: "spring-boot-startup",
    region: "java-backend",
    title: "Spring Boot startup and auto-configuration",
    kind: "concept",
    tags: ["spring-boot", "java"],
    summary: "Spring Boot auto-configures beans based on the classpath and properties; @ConditionalOn… annotations decide what is created, and --debug prints the conditions report.",
    body: `- Run with \`--debug\` to see the auto-configuration report (why a bean was or wasn't created).
- Exclude with \`@SpringBootApplication(exclude = …)\`.
- Lazy init (\`spring.main.lazy-initialization=true\`) speeds dev startup, hides wiring errors until first use.`,
    age: 150,
    memory: [4, 35, 0.8],
  },
  {
    key: "jpa-n-plus-1",
    region: "java-backend",
    title: "Fix: JPA N+1 queries on an order listing page",
    kind: "fix",
    tags: ["jpa", "hibernate", "performance"],
    summary: "A listing loaded 200 orders then lazily loaded each order's items (201 queries); a fetch join / @EntityGraph reduced it to one query.",
    body: `\`\`\`java
@EntityGraph(attributePaths = {"items", "customer"})
List<Order> findByStatus(Status status);
\`\`\`
Detect with \`spring.jpa.properties.hibernate.generate_statistics=true\` or datasource-proxy in tests (assert query count).`,
    age: 66,
    memory: [2, 30, 0.65],
  },
  {
    key: "gc-tuning",
    region: "java-backend",
    title: "JVM garbage collectors: G1 vs ZGC",
    kind: "concept",
    tags: ["jvm", "gc", "performance"],
    summary: "G1 is the balanced default; ZGC (generational since JDK 21) keeps pauses under a millisecond for large heaps at some throughput cost.",
    body: `- Default to G1. Switch to \`-XX:+UseZGC -XX:+ZGenerational\` for latency-sensitive services with big heaps.
- Set \`-Xms = -Xmx\` in containers; use \`-XX:MaxRAMPercentage\` instead of fixed sizes.
- Read GC logs (\`-Xlog:gc*\`) before tuning anything.`,
    age: 170,
    memory: [1, 160, 0.45],
  },
  {
    key: "idempotency",
    region: "java-backend",
    title: "Idempotency keys for POST APIs",
    kind: "concept",
    tags: ["api", "reliability", "design"],
    summary: "Clients send an Idempotency-Key header; the server stores the first response for that key and replays it on retries, making retries safe.",
    body: `Store (key, request hash, response, status) with a TTL. Same key + different body → 422. Combine with DynamoDB conditional writes for exactly-once effects.`,
    age: 44,
    memory: [2, 21, 0.6],
  },
  {
    key: "circuit-breaker",
    region: "java-backend",
    title: "Circuit breakers with Resilience4j",
    kind: "concept",
    tags: ["resilience", "spring-boot", "microservices"],
    summary: "A circuit breaker stops calling a failing dependency after a failure-rate threshold and probes it again later, preventing cascading failures.",
    body: `States: CLOSED → OPEN (fail fast) → HALF_OPEN (trial calls). Pair with timeouts and bulkheads; a breaker without a timeout never trips on slow calls.`,
    age: 115,
    memory: [2, 80, 0.55],
  },
  {
    key: "structured-logging",
    region: "java-backend",
    title: "Structured logging with MDC",
    kind: "snippet",
    tags: ["logging", "observability", "java"],
    summary: "Put request/trace ids in the SLF4J MDC and log JSON so CloudWatch/OpenSearch can filter by field.",
    body: `\`\`\`java
MDC.put("traceId", traceId);
try { chain.doFilter(req, res); } finally { MDC.clear(); }
\`\`\`
With virtual threads, MDC is still ThreadLocal-based — set it inside the task.`,
    age: 18,
    memory: [1, 18, 0.5],
  },

  /* ───────────── Data & Search ───────────── */
  {
    key: "shard-sizing",
    region: "data-search",
    title: "OpenSearch shard sizing",
    kind: "lesson",
    tags: ["opensearch", "shards", "performance"],
    summary: "Aim for 10–50 GB per shard; too many small shards waste heap and slow the cluster, too few large shards limit parallelism and recovery speed.",
    body: `- Search-heavy: 10–30 GB/shard. Logs: 30–50 GB.
- ≤ 20 shards per GB of heap (rule of thumb).
- Use rollover/ISM for time-based data instead of one giant index.`,
    age: 88,
    memory: [3, 14, 0.7],
  },
  {
    key: "bm25",
    region: "data-search",
    title: "BM25 relevance scoring",
    kind: "concept",
    tags: ["search", "bm25", "relevance"],
    summary: "BM25 scores documents by term frequency (with saturation), inverse document frequency, and document length normalisation.",
    body: `Parameters: \`k1\` (TF saturation, default 1.2) and \`b\` (length normalisation, default 0.75). Lexical search still beats embeddings for exact identifiers, error codes and acronyms.`,
    age: 105,
    memory: [2, 55, 0.6],
  },
  {
    key: "hybrid-search",
    region: "data-search",
    title: "Hybrid search: BM25 + vectors with RRF",
    kind: "concept",
    tags: ["search", "hybrid", "vector-search"],
    summary: "Combine lexical (BM25) and semantic (vector) results with reciprocal rank fusion to get exact-match precision and semantic recall.",
    body: `RRF score = Σ 1 / (k + rank), k ≈ 60. No score normalisation needed. OpenSearch has a hybrid query + normalization processor; Cortex does RRF in SQL-land with Postgres full-text + pgvector.`,
    age: 28,
    memory: [2, 7, 0.7],
  },
  {
    key: "analyzers",
    region: "data-search",
    title: "Analyzers, tokenizers and mappings",
    kind: "concept",
    tags: ["opensearch", "mapping", "analyzer"],
    summary: "An analyzer = char filters → tokenizer → token filters; use keyword fields for exact match/aggregations and text fields for full-text search.",
    body: `Multi-field pattern:
\`\`\`json
"title": { "type": "text", "fields": { "raw": { "type": "keyword" } } }
\`\`\`
Mappings can't change in place — reindex into a new index and swap an alias.`,
    age: 92,
    memory: [2, 65, 0.55],
  },
  {
    key: "reindex-alias",
    region: "data-search",
    title: "Zero-downtime reindex with aliases",
    kind: "lesson",
    tags: ["opensearch", "reindex", "migration"],
    summary: "Always read and write through an alias; build the new index, reindex, then atomically swap the alias so clients never notice.",
    body: `1. Create \`products_v2\` with new mapping.
2. \`_reindex\` from \`products_v1\` (throttle with \`requests_per_second\`).
3. Catch up writes (dual-write or replay from the stream).
4. \`POST _aliases\` remove v1 / add v2 in one request.`,
    age: 47,
    memory: [2, 12, 0.65],
  },
  {
    key: "postgres-indexes",
    region: "data-search",
    title: "Postgres index types: B-tree, GIN, BRIN",
    kind: "concept",
    tags: ["postgres", "index", "sql"],
    summary: "B-tree for equality/range, GIN for arrays, JSONB and full-text, BRIN for huge naturally-ordered tables like time series.",
    body: `- Check with \`EXPLAIN (ANALYZE, BUFFERS)\`.
- Partial indexes (\`WHERE status = 'open'\`) are tiny and fast.
- pgvector adds HNSW / IVFFlat for vectors.`,
    age: 125,
    memory: [2, 85, 0.5],
  },
  {
    key: "kafka-partitions",
    region: "data-search",
    title: "Kafka partitions and ordering",
    kind: "concept",
    tags: ["kafka", "streaming"],
    summary: "Kafka guarantees order only within a partition; the message key decides the partition, and a consumer group can have at most one consumer per partition.",
    body: `Choose keys so related events (same order id) land in the same partition. More partitions = more parallelism, but more open files and longer rebalances.`,
    age: 135,
    memory: [1, 135, 0.4],
  },
  {
    key: "cap",
    region: "data-search",
    title: "CAP theorem in practice",
    kind: "concept",
    tags: ["distributed-systems", "consistency"],
    summary: "During a network partition a distributed store must choose consistency or availability; outside partitions the real trade-off is latency vs consistency.",
    body: `DynamoDB: AP by default (eventually consistent reads), optional strongly consistent reads within a region. OpenSearch: favours availability; refresh interval makes search near-real-time.`,
    age: 145,
    memory: [1, 140, 0.5],
  },

  /* ───────────── Personal / Life ───────────── */
  {
    key: "driving-roundabouts",
    region: "personal-life",
    title: "Driving: roundabout rules",
    kind: "lesson",
    tags: ["driving", "road-rules"],
    summary: "Give way to traffic already on the roundabout, signal left/right according to your exit, and pick the lane for your exit before entering.",
    body: `- Approach slowly, look right, give way to vehicles already circulating.
- 1st exit: left lane, signal left. Straight on: no signal on approach, signal left after passing the exit before yours. Right: right lane, signal right, then left before your exit.
- Watch for cyclists and long vehicles taking two lanes.`,
    age: 24,
    memory: [3, 2, 0.6],
  },
  {
    key: "driving-mirrors",
    region: "personal-life",
    title: "Driving: Mirror – Signal – Manoeuvre",
    kind: "lesson",
    tags: ["driving"],
    summary: "Before any change of speed or direction: check mirrors, signal if it helps anyone, then position, speed and look before manoeuvring.",
    body: `MSM / PSL routine. Blind-spot check before pulling out and before changing lanes. Instructor note: I forget the left mirror before turning left — practise it.`,
    age: 27,
    memory: [4, 1, 0.7],
  },
  {
    key: "driving-parallel",
    region: "personal-life",
    title: "Driving: parallel parking reference points",
    kind: "note",
    tags: ["driving", "parking"],
    summary: "Stop alongside the parked car, reverse until its rear aligns with your rear window, full lock toward the kerb, straighten at 45°, then opposite lock.",
    body: `Go slow — clutch control. If the kerb appears in the wrong spot of the side mirror, pull forward and retry rather than forcing it.`,
    age: 12,
    memory: [1, 12, 0.4],
  },
  {
    key: "sleep",
    region: "personal-life",
    title: "Sleep habits that actually helped",
    kind: "lesson",
    tags: ["health", "sleep", "habits"],
    summary: "Fixed wake time (even weekends), no caffeine after 1 pm, and screens out of the bedroom made the biggest difference.",
    body: `Tracked for 6 weeks. Wake time consistency mattered more than bedtime. Alcohol wrecks deep sleep even if I fall asleep faster.`,
    age: 60,
    memory: [2, 45, 0.6],
  },
  {
    key: "spaced-repetition",
    region: "personal-life",
    title: "Spaced repetition and the forgetting curve",
    kind: "concept",
    tags: ["learning", "memory"],
    summary: "Memory decays exponentially after learning; reviewing just before you'd forget resets the curve and makes it flatter each time.",
    body: `Ebbinghaus forgetting curve: R = e^(−t/S). Each successful recall increases stability S. Active recall (quizzing yourself) beats re-reading. This is the engine behind Cortex's glow and reviews.`,
    age: 110,
    memory: [5, 9, 0.85],
  },
  {
    key: "budget",
    region: "personal-life",
    title: "Monthly budget: the 50/30/20 starting point",
    kind: "note",
    tags: ["finance", "budget"],
    summary: "50% needs, 30% wants, 20% saving/investing — then automate the 20% on payday so it never feels optional.",
    body: `Automated transfer on salary day. Review subscriptions every quarter (found 3 unused ones last time).`,
    age: 75,
    memory: [1, 75, 0.5],
  },
  {
    key: "deep-work",
    region: "personal-life",
    title: "Deep work blocks",
    kind: "lesson",
    tags: ["productivity", "habits", "focus"],
    summary: "Two 90-minute no-Slack blocks a day produced more real output than a full day of interrupted work.",
    body: `Calendar-block them. Phone in another room. Write the single goal of the block before starting.`,
    age: 5,
    memory: [0, null, 0.6],
  },
  {
    key: "til-pgvector",
    region: "data-search",
    title: "pgvector: vectors inside Postgres",
    kind: "concept",
    tags: ["pgvector", "postgres", "vector-search"],
    summary: "pgvector adds a vector type, distance operators and ANN indexes (HNSW, IVFFlat) to Postgres, so graph tables and embeddings can live in one database.",
    body: `\`\`\`sql
CREATE EXTENSION vector;
SELECT id FROM nodes ORDER BY embedding <=> $1 LIMIT 10;
CREATE INDEX ON nodes USING hnsw (embedding vector_cosine_ops);
\`\`\`
One store for nodes, edges and embeddings is simpler than running a graph DB and a vector DB for personal scale.`,
    age: 3,
    memory: [0, null, 0.6],
  },
  {
    key: "til-opensearch-knn",
    region: "data-search",
    title: "OpenSearch k-NN vector search",
    kind: "concept",
    tags: ["opensearch", "vector-search", "knn"],
    summary: "OpenSearch stores vectors in knn_vector fields with HNSW (nmslib/faiss/lucene engines) and supports filtering and hybrid queries; AOSS offers it as a vector search collection.",
    body: `Use the faiss or lucene engine for filtered k-NN. In AOSS, choose the *vector search* collection type.`,
    age: 1,
    memory: [0, null, 0.5],
  },
];

export const SEED_EDGES: Array<[string, string, EdgeType, number?]> = [
  ["aoss-migration", "aoss", "depends_on"],
  ["aoss-ocu", "aoss", "part_of"],
  ["aoss-migration", "reindex-alias", "used_in", 0.8],
  ["aoss-migration", "analyzers", "related", 0.6],
  ["aoss", "shard-sizing", "contrasts_with", 0.6],
  ["til-opensearch-knn", "aoss", "used_in"],
  ["til-opensearch-knn", "embeddings", "depends_on"],
  ["dynamo-single-table", "dynamo-gsi", "depends_on"],
  ["dynamo-hot-partition", "dynamo-single-table", "related"],
  ["dynamo-gsi", "cap", "related", 0.5],
  ["idempotency", "dynamo-single-table", "used_in", 0.6],
  ["sqs-dlq", "eventbridge", "related"],
  ["lambda-cold-start", "virtual-threads", "contrasts_with", 0.4],
  ["lambda-cold-start", "gc-tuning", "related", 0.5],
  ["sqs-dlq", "lambda-cold-start", "related", 0.5],
  ["vpc-endpoints", "s3-consistency", "related", 0.4],
  ["iam-policy-eval", "aoss", "used_in", 0.6],
  ["cdk", "sqs-dlq", "used_in", 0.5],
  ["graphrag", "rag", "depends_on"],
  ["rag", "embeddings", "depends_on"],
  ["rag", "chunking", "depends_on"],
  ["hybrid-search", "bm25", "depends_on"],
  ["hybrid-search", "embeddings", "depends_on"],
  ["rag", "hybrid-search", "used_in"],
  ["hallucination", "rag", "related"],
  ["prompt-caching", "context-window", "related"],
  ["mcp", "claude-code", "used_in"],
  ["agents", "mcp", "related"],
  ["graphrag", "til-pgvector", "used_in", 0.7],
  ["til-pgvector", "postgres-indexes", "part_of"],
  ["til-pgvector", "embeddings", "depends_on"],
  ["shard-sizing", "reindex-alias", "related"],
  ["analyzers", "bm25", "related"],
  ["reindex-alias", "analyzers", "depends_on"],
  ["kafka-partitions", "cap", "related", 0.4],
  ["virtual-threads", "completable-future", "contrasts_with"],
  ["virtual-threads", "structured-logging", "related", 0.5],
  ["spring-boot-startup", "circuit-breaker", "related", 0.5],
  ["jpa-n-plus-1", "spring-boot-startup", "used_in", 0.5],
  ["jpa-n-plus-1", "postgres-indexes", "related", 0.5],
  ["circuit-breaker", "idempotency", "related", 0.6],
  ["gc-tuning", "virtual-threads", "related", 0.4],
  ["driving-roundabouts", "driving-mirrors", "depends_on"],
  ["driving-parallel", "driving-mirrors", "depends_on"],
  ["spaced-repetition", "sleep", "related", 0.5],
  ["deep-work", "spaced-repetition", "related", 0.4],
  ["spaced-repetition", "graphrag", "learned_from", 0.3],
];

/** AI-style suggestions (dotted until confirmed) to show the feature in the demo. */
export const SEED_SUGGESTED: Array<[string, string, EdgeType, string]> = [
  ["til-opensearch-knn", "hybrid-search", "related", "Both cover vector retrieval in search engines"],
  ["deep-work", "claude-code", "related", "Focus blocks + AI pairing workflow"],
  ["structured-logging", "dynamo-hot-partition", "related", "Logs with tenant ids would have spotted the hot key sooner"],
];
