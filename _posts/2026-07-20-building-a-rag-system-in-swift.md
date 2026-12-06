---
layout: insight
title: "Building a RAG System in Swift: On-Device Retrieval with Core ML and FAISS"
permalink: /en/blog/rag-system-in-swift/
date: 2026-07-20
lang: en
category: AI Development
tags: [RAG, Swift, Core ML, FAISS, Vector Search, iOS, On-Device AI]
description: "A practical walkthrough of building a Retrieval-Augmented Generation pipeline in Swift — chunking, embeddings with Core ML, vector search with FAISS, and grounding an LLM's answers on-device."
---

<!-- DRAFT — review and adjust before the publish date (2026-07-20). This is scheduled to go live automatically via the daily build. -->

# Building a RAG System in Swift: On-Device Retrieval with Core ML and FAISS

Most "add AI to your app" tutorials stop at wiring a chat box to an API. That is the easy 20%. The hard, valuable 80% is **making the model answer from *your* data** — a manual, a product catalog, a knowledge base — without hallucinating. That is what Retrieval-Augmented Generation (RAG) is for, and as an iOS engineer you are in an unusually good position to ship it well: you already think about memory, latency, and doing work on-device.

This is how I approach a RAG pipeline in Swift.

## What RAG actually is

RAG replaces "hope the model memorised the answer" with "hand the model the relevant passage, then ask." Four stages:

1. **Chunk** your source documents into passages small enough to be specific, large enough to be meaningful.
2. **Embed** each chunk into a vector (a list of floats that captures meaning).
3. **Retrieve** the chunks whose vectors are closest to the embedded question.
4. **Generate** an answer by giving those chunks to the LLM as context.

The retrieval step is a nearest-neighbour search over vectors. That is where FAISS earns its place.

## Stage 1 — Chunking

Naïve chunking (split every N characters) breaks sentences and destroys meaning. Split on structure first, then pack:

- Prefer paragraph and heading boundaries.
- Target ~200–400 tokens per chunk.
- Overlap neighbours by ~15% so an answer that straddles a boundary is still retrievable.

Keep the source location with each chunk — you will want it for citations.

## Stage 2 — Embeddings with Core ML

You have two honest options:

- **On-device**: convert a sentence-embedding model (e.g. a MiniLM-class model) to Core ML with `coremltools`. Everything stays on the phone — no network, no data leaving the device, which is a real selling point in healthcare and finance.
- **API**: call an embeddings endpoint. Simpler, but now you have a privacy and latency story to defend.

For on-device, the Core ML model takes tokenised text and returns a fixed-length vector. Normalise it (L2) so cosine similarity reduces to a dot product.

```swift
// Pseudocode — the shape that matters, not the exact API
let tokens = tokenizer.encode(text)
let embedding = try embedModel.prediction(input: tokens).pooledOutput   // [Float], length 384
let normalized = embedding.l2Normalized()
```

## Stage 3 — Vector search with FAISS

FAISS (Facebook AI Similarity Search) is a C++ library for exactly this. For a few thousand chunks a flat index is plenty and returns exact results:

```
index = faiss.IndexFlatIP(384)   // inner product on normalized vectors == cosine
index.add(all_chunk_vectors)
scores, ids = index.search(query_vector, k=5)
```

If you built FAISS from source and hit the classic install pain, I wrote that up separately in [FAISS installation](/en/insights/vector-database/faiss-installation/). From Swift you have two routes: bridge to the C++ library directly, or run FAISS in a small local Python/HTTP sidecar during prototyping and port to a native index later. Start with whichever gets you to a working retrieval loop fastest.

## Stage 4 — Generation, grounded

Now assemble the prompt: the retrieved chunks, then the question, then an instruction to answer *only* from the provided context and to say "I don't know" otherwise. That last clause is what separates a demo from something you would put in front of a client.

```
System: Answer using ONLY the context below. If the answer isn't there, say you don't know.
Context:
[chunk 1] ... [chunk 2] ...
Question: <user question>
```

Return the citations alongside the answer. Users trust an answer they can verify.

## Why this is a good bridge from iOS

Everything that makes iOS engineering hard — tight memory budgets, cold-start latency, doing real work without a round-trip to a server — is exactly what makes on-device RAG hard, and therefore valuable. The AI part is a few weeks of learning. The engineering discipline took you thirteen years.

If you are building something in this space and want a second pair of hands, [that is what I do](/en/services/).
