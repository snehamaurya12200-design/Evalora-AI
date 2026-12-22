export interface EvaluationSample {
  id: string;
  label: string;
  modelLabel: string;
  prompt: string;
  responseText: string;
}

export const EVALUATION_SAMPLES: EvaluationSample[] = [
  {
    id: 'tech-cache',
    label: 'Technical Explanation',
    modelLabel: 'Draft — Engineering Docs',
    prompt:
      'Explain the difference between write-through and write-back caching, and recommend one for a financial ledger system with strict durability requirements.',
    responseText:
      'Write-through caching writes every update synchronously to both the cache and the backing store before confirming the write to the caller. Write-back caching writes only to the cache first and flushes dirty entries to the backing store later in the background.\n\nFor a financial ledger, write-through caching is usually preferred because committed writes are immediately durable in the primary store, avoiding the risk of losing un-flushed transactions if a cache node crashes. Write-back caching can be faster for write-heavy workloads, so it works fine for analytics or temporary counters, though some teams say it is always better in every case.\n\nIn practice, a ledger should also rely on database transactions and an append-only audit log.',
  },
  {
    id: 'support-refund',
    label: 'Customer Support Reply',
    modelLabel: 'Draft — Support Bot',
    prompt:
      'A customer was charged twice for their monthly Pro subscription ($29) due to a checkout retry. Draft a polite, clear response explaining what happened and what to expect next.',
    responseText:
      'Hi there,\n\nThanks for reaching out! Sorry about that billing hiccup. Sometimes if you click pay twice, our system processes both charges automatically.\n\nWe have issued a refund for the extra $29 charge and it should show up on your bank statement shortly. Let us know if you need anything else!\n\nBest,\nSupport Team',
  },
  {
    id: 'executive-summary',
    label: 'Product Brief Summary',
    modelLabel: 'Draft — Analyst Assistant',
    prompt:
      'Summarize the key risks of adopting a single-vendor LLM API for a healthcare intake product, and list two concrete mitigation strategies.',
    responseText:
      'Relying on a single LLM vendor introduces three primary risks for healthcare intake: availability outages that halt patient triage, sudden pricing or model-deprecation changes that affect accuracy and unit economics, and regulatory/privacy exposure if vendor data-retention policies shift.\n\nTwo practical mitigations:\n1. Introduce an internal provider abstraction layer with automated regression evals so traffic can fail over to a secondary compliant model without rewriting business logic.\n2. Keep sensitive Protected Health Information minimized or de-identified before inference, backed by a signed Business Associate Agreement and zero-data-retention configuration.',
  },
];

export interface ComparisonSample {
  id: string;
  label: string;
  prompt: string;
  labelA: string;
  labelB: string;
  responseA: string;
  responseB: string;
}

export const COMPARISON_SAMPLES: ComparisonSample[] = [
  {
    id: 'cmp-sql',
    label: 'SQL Indexing Question',
    prompt:
      'When should I use a composite index in PostgreSQL instead of two separate single-column indexes?',
    labelA: 'Model A (Concise)',
    labelB: 'Model B (Detailed)',
    responseA:
      'Use a composite index when queries frequently filter or sort by both columns together, especially with equality conditions followed by a range condition (leading column rule). Two separate single-column indexes can still work via bitmap index scans, but they require extra memory and I/O compared to a single targeted composite B-tree index.',
    responseB:
      'Composite indexes are always faster than single-column indexes in PostgreSQL, so you should combine all your columns into one big index on every table. That way Postgres never needs to do extra work when reading rows.',
  },
  {
    id: 'cmp-email',
    label: 'Incident Communication',
    prompt:
      'Write a short customer-facing status update for a 22-minute API latency spike that is now resolved.',
    labelA: 'Draft Alpha',
    labelB: 'Draft Beta',
    responseA:
      'Status: Resolved\n\nBetween 14:12 and 14:34 UTC, customers experienced elevated API latency caused by connection pool saturation following a configuration rollout. We reverted the change at 14:31 UTC and latency returned to normal baselines at 14:34 UTC. No customer data was lost. A follow-up postmortem will be shared within 48 hours.',
    responseB:
      'We noticed some slowness earlier today due to unexpected traffic and everything should be working fine now. Sorry for the inconvenience and thanks for your patience as we continue to monitor our servers.',
  },
];
