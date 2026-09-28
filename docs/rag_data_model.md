# RAG Data Model

## Purpose
The RAG (Retrieval-Augmented Generation) layer provides long-form knowledge for the AI Agent to answer complex customer questions.

## RAG vs Catalog
- **Catalog**: Structured facts (specs, prices, features) for deterministic queries
- **RAG**: Unstructured/semi-structured documents for contextual knowledge

**Rule**: Exact numerical specs MUST come from Catalog, not RAG vector search.

## Knowledge Source Directory
```
data/knowledge_sources/vinfast/
  vf3/
  vf5/
  vf6/
  vf7/
  vf8/
  vf8_all_new/
  vf9/
  general/
```

## Document Types
- Brochure sections
- FAQ Q&A pairs
- Warranty policy sections
- Charging guide sections
- Feature explanations
- Sales/ownership policy sections

## Chunk Metadata Schema
```json
{
  "chunk_id": "vf6-faq-range-001",
  "vehicle_id": "vf6",
  "variant_id": "vf6_plus",
  "part_ids": ["battery"],
  "feature_ids": ["fast_charging"],
  "topic": "charging",
  "source_id": "src_vf6_faq",
  "section": "Câu hỏi về sạc pin",
  "effective_date": "2026-09-26",
  "content": "..."
}
```

## Chunking Strategy
Prefer semantic chunking by:
1. Heading / subheading sections
2. Feature section boundaries
3. FAQ question-answer pairs
4. Part-specific sections

Avoid arbitrary character splitting.

## RAG Retrieval Context
When the Agent receives a question, it will:
1. Search Catalog first for structured facts
2. If additional context needed, search RAG
3. Combine both into a grounded response
