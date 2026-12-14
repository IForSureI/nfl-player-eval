# Build context is the repo root so the image can read db/migrations.
FROM python:3.12-slim
WORKDIR /app
COPY etl/requirements.txt etl/requirements.txt
RUN pip install --no-cache-dir -r etl/requirements.txt
COPY db/ db/
COPY etl/ etl/
WORKDIR /app/etl
ENV DATA_DIR=/app/data/raw
RUN useradd --create-home etl && mkdir -p /app/data && chown etl /app/data
USER etl
ENTRYPOINT ["python", "-m", "player_eval_etl"]
CMD ["run"]
