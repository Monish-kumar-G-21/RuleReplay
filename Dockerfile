FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 RR_CONTAINER=1 RR_DATA=/data
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --create-home rr && mkdir /data && chown rr /data
COPY app.py .
COPY rr/ rr/
COPY docs/ docs/
USER rr
EXPOSE 8765
CMD ["python","app.py"]
