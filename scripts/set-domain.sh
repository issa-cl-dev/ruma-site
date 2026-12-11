#!/usr/bin/env bash
# Меняет адрес сайта в ссылках для поисковиков и соцсетей (canonical, og:url, og:image, JSON-LD).
#   ./scripts/set-domain.sh ruma-coffee.ru
# Ссылки внутри сайта относительные, их менять не нужно.
set -euo pipefail

DOMAIN="${1:-}"
if [ -z "$DOMAIN" ]; then
  echo "Укажите домен: ./scripts/set-domain.sh ruma-coffee.ru" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
OLD="https://ruma.geraevinc.workers.dev/ruma-site/"
NEW="https://$DOMAIN/"

for f in index.html menu.html rolls.html scripts/build-redirects.cjs; do
  sed -i '' "s#$OLD#$NEW#g" "$f"
done

echo "Адрес заменён на $NEW. Осталось ссылок на старый адрес:"
git grep -n "workers.dev" -- index.html menu.html rolls.html scripts/build-redirects.cjs || echo "  нет"
