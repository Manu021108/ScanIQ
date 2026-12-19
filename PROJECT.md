# Mobile-Based Document Scanner and Intelligent Information Extractor

## Abstract and problem

Paper receipts and letters are hard to retrieve by content. ScanIQ combines local page capture and editable recognition with optional online analysis. The design keeps the guest workflow independent of registration. The research question is whether semantic retrieval improves evidence selection over keyword matching on noisy scanned text.

## Literature and design

Zhang et al., [OneGen, Findings of EMNLP 2024, pp. 4088–4119](https://aclanthology.org/2024.findings-emnlp.237/) investigate retrieval and generation within one autoregressive model. Special retrieval tokens supply representations trained using contrastive supervision. Their approach addresses the cost of switching between generation and separate retrieval models. The paper studies tasks including multi-hop question answering and entity linking. It does not validate mobile OCR quality.

ScanIQ uses conventional retrieval-augmented generation. FastEmbed on the backend encodes page chunks and the question. Python ranks cosine similarity and sends five excerpts to GPT-OSS 120B on Groq. It neither trains retrieval tokens nor implements OneGen. Summary and extraction use full submitted text. Classification offline is heuristic. No published scores are attributed to ScanIQ.

## Architecture

```mermaid
flowchart TD
 UI[React Native] --> K[Expo Kotlin module]
 K --> ML[Google scanner and Latin OCR]
 K --> DB[SQLite and app files]
 UI --> Auth[Firebase Auth]
 UI --> API[FastAPI]
 API --> Auth
 API --> Cloud[Supabase Storage and Firestore]
 API --> Rank[Chunking and cosine ranking]
 Rank --> Local[FastEmbed on server]
 Rank --> Models[Groq GPT-OSS]
```

## Document model

```mermaid
classDiagram
 Library "1" *-- "*" Document
 Document "1" *-- "1..*" Page
 Document "1" *-- "*" Field
 class Document {
   string id
   string title
   string category
   string folder
   string tags
   boolean star
 }
 class Page {
   string original
   string uri
   string text
 }
 class Field {
   string label
   string value
   string evidence
   int page
   boolean verified
 }
```

SQLite library.k selects the guest or UID. library.v contains the ordered JSON array. The cloud object private/{sha256(uid)}/snapshot.json contains a copy with base64 files. Firestore snapshots/{uid} stores size, time and count.

## Question sequence

```mermaid
sequenceDiagram
 actor User
 User->>App: Confirm sharing OCR text
 App->>API: Pages, question and token
 API->>Firebase: Verify identity
 Firebase-->>API: Verified UID
 API->>API: Embed query and passages with FastEmbed
 API->>API: Rank passages
 API->>Provider: Ask with top five excerpts
 Provider-->>API: Answer
 API-->>App: Answer and page excerpts
 App-->>User: Review with original
```

## Tests and evaluation

| Check | Observed outcome |
|---|---|
| npm test using Node strip-types | Seven assertions passed on category, evidence page, email, keyword inclusion and exclusion, CSV safety and empty input |
| python server/test_retrieval.py | Three assertions passed on page provenance, ranking with synthetic vectors and chunk splitting |
| Python bytecode compilation | Passed for main.py |
| TypeScript and Metro Android export | Passed with locally cached packages |
| Expo native discovery | dev.scaniq.ScanModule found |
| Android build, installation and physical scans | Pending |
| Auth, backup, AI and API integration | Pending |

Device protocol: deny camera permission and verify import remains usable. Cancel capture and verify no document appears. Test first-run and subsequent offline scans. Scan a skewed sheet, adjust corners, rotate, reset, reorder, close and reopen. Compare exported page order and contrast in an independent PDF reader. Verify invalid PDFs fail gracefully. Verify guest and signed-in data remain separate. Attempt restore from a second test account and expect no access to the first snapshot. Record phone, OS and build ID with screenshots of home, corrected page, OCR, fields, answer and exported PDF.

For a future experiment collect consented or synthetic pages by category under even light, glare and skew. Reserve a held-out set. Transcribe pages and independently annotate expected fields and answer pages before running either method. Report character edit distance divided by reference length, exact field precision/recall/F1, retrieval recall at five, citation correctness and median end-to-end latency. Compare the same questions and OCR output across keyword and embedding retrieval. Report misses separately from generation errors. No measured OCR or AI accuracy is available.

## Viva

- Why on-device OCR? It supports disconnected capture and avoids sending images for recognition.
- Why overlap chunks? A field can span a chunk boundary. Overlap trades additional tokens for continuity.
- What does cosine measure? Directional similarity between embedding vectors after normalization.
- What does verified mean? A person checked the value. It is independent of model confidence.
- How can retrieval fail? OCR may corrupt a name or split a table, removing the evidence needed for an answer.
- What comes next? Device evaluation, encrypted storage, versioned sync and offline multilingual models.

