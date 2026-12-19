FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py retrieval.py provider.py backups.py ./
ENV FASTEMBED_CACHE_PATH=/app/models OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONUNBUFFERED=1 HOME=/app/models
RUN mkdir /app/models && chown 10001 /app/models
USER 10001
RUN python -c "from retrieval import encoder; encoder()"
CMD ["sh","-c","exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
