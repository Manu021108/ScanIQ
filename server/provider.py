import os
from functools import lru_cache


def chat_model():
    return os.getenv("GROQ_MODEL", "").strip() or "openai/gpt-oss-120b"


@lru_cache(maxsize=1)
def groq_client(factory):
    return factory(api_key=os.environ["GROQ_API_KEY"].strip(),
                   base_url="https://api.groq.com/openai/v1",
                   timeout=50, max_retries=1)
