FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m genie && mkdir /state && chown genie /state
COPY main.py planner.py storage.py concierge.py oauth.py payments.py results.json ./
COPY data ./data
COPY web ./web
ENV DATABASE=/state/genie.db PORT=8011
USER genie
EXPOSE 8011
CMD ["sh","-c","exec uvicorn main:app --host 0.0.0.0 --port $PORT"]
