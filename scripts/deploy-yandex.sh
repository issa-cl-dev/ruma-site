#!/usr/bin/env bash
# Загрузка сайта в Yandex Object Storage.
#
#   ./scripts/deploy-yandex.sh <имя-бакета>            — только показать, что будет загружено (ничего не отправляет)
#   ./scripts/deploy-yandex.sh <имя-бакета> --upload   — загрузить файлы
#
# Имя бакета совпадает с доменом сайта, например ruma-coffee.ru.
# Ключи доступа берутся из профиля AWS CLI "ruma" (настраивается один раз: aws configure --profile ruma).
# Тип каждого файла задаётся явно: Object Storage сам определяет его не всегда верно (CSS может прийти как text/plain).
set -euo pipefail

BUCKET="${1:-}"
MODE="${2:-}"
if [ -z "$BUCKET" ]; then
  echo "Укажите имя бакета: ./scripts/deploy-yandex.sh ruma-coffee.ru [--upload]" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
ENDPOINT="https://storage.yandexcloud.net"
PROFILE="${AWS_PROFILE:-ruma}"

# Файлы сайта из git, без служебных: проверки, скрипты, настройки, описание.
FILES=$(git -c core.quotePath=false ls-files | grep -vE '^(\.|tests/|scripts/|redirect-worker/|package(-lock)?\.json$|.*\.md$|vercel\.json$)')

type_of() {
  case "$1" in
    *.html) echo "text/html; charset=utf-8" ;;
    *.css) echo "text/css; charset=utf-8" ;;
    *.js) echo "text/javascript; charset=utf-8" ;;
    *.webmanifest) echo "application/manifest+json" ;;
    *.json) echo "application/json" ;;
    *.webp) echo "image/webp" ;;
    *.png) echo "image/png" ;;
    *.jpg|*.jpeg) echo "image/jpeg" ;;
    *.svg) echo "image/svg+xml" ;;
    *.ico) echo "image/x-icon" ;;
    *.woff2) echo "font/woff2" ;;
    *.txt) echo "text/plain; charset=utf-8" ;;
    *) echo "" ;;
  esac
}

# Страницы и манифест всегда проверяются заново, чтобы гости сразу видели новое меню.
# CSS и JS подключаются с ?v=, поэтому их можно хранить в кеше дольше.
cache_of() {
  case "$1" in
    *.html|*.webmanifest) echo "no-cache" ;;
    *.css|*.js) echo "public, max-age=86400" ;;
    *) echo "public, max-age=604800" ;;
  esac
}

count=0
for f in $FILES; do
  t=$(type_of "$f")
  if [ -z "$t" ]; then
    echo "Неизвестный тип файла, остановка: $f" >&2
    exit 1
  fi
  c=$(cache_of "$f")
  if [ "$MODE" = "--upload" ]; then
    aws --profile "$PROFILE" --endpoint-url="$ENDPOINT" s3 cp "$f" "s3://$BUCKET/$f" \
      --no-guess-mime-type --content-type "$t" --cache-control "$c" --only-show-errors
    echo "загружен: $f"
  else
    printf '%-50s %-32s %s\n' "$f" "$t" "$c"
  fi
  count=$((count + 1))
done

if [ "$MODE" = "--upload" ]; then
  echo "Готово: загружено файлов — $count. Сайт: https://$BUCKET/"
else
  echo "Пробный запуск: будет загружено файлов — $count. Для загрузки добавьте --upload."
fi
