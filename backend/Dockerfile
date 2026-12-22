FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential default-libmysqlclient-dev pkg-config \
    && rm -rf /var/lib/apt/lists/*

COPY requirements /app/requirements
RUN pip install -r requirements/mysql.txt

COPY . /app
RUN DJANGO_SECRET_KEY=build DB_ENGINE=sqlite python manage.py collectstatic --noinput

RUN useradd --create-home app && chown -R app /app
USER app

EXPOSE 8000
CMD ["gunicorn", "jaivorg.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "60"]
