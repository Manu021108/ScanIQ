from functools import lru_cache


@lru_cache(maxsize=1)
def encoder():
    from fastembed import TextEmbedding
    return TextEmbedding(model_name="BAAI/bge-small-en-v1.5", threads=1)


def embed(texts):
    return [vector.tolist() for vector in encoder().embed(texts, batch_size=2)]


def chunks(documents):
    for doc in documents:
        for page, text in enumerate(doc.pages, 1):
            for start in range(0, len(text), 1050):
                part = text[start:start+1200].strip()
                if part:
                    yield doc.id, page, part


def ranked(rows, vectors):
    query, *items = vectors
    if len(items) != len(rows):
        raise ValueError('Missing embeddings')
    def cosine(vector):
        dot = sum(a*b for a,b in zip(query, vector, strict=True))
        norm = (sum(a*a for a in query)*sum(b*b for b in vector))**0.5
        return dot/norm if norm else 0
    return [row for _, row in sorted(zip(map(cosine, items), rows), reverse=True)]

