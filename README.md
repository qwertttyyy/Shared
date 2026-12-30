# Shared

Личное веб-хранилище заметок и файлов с синхронизацией между устройствами.

Записи доступны только владельцу аккаунта. Заметки и файлы хранятся в одной ленте, которая обновляется через WebSocket. Можно прикрепить несколько файлов за раз, скачать их и открыть изображения JPEG, PNG и WebP прямо в браузере. Лимит по умолчанию — 25 МиБ на файл.

Заметки и метаданные файлов хранятся в PostgreSQL, содержимое файлов — в отдельном томе Docker при запуске через Compose.

**Стек** — React, TypeScript, Vite, TanStack Query, Go (`net/http`, chi и `coder/websocket`), PostgreSQL, GORM, Goose, Docker Compose и Nginx.

## Быстрый запуск

Понадобятся Docker и Docker Compose. Из корня проекта запустите PostgreSQL, Go API и Vite.

```bash
docker compose -f docker-compose.local.yml up -d --build
```

Откройте **http://localhost:5173** и зарегистрируйтесь. При первом запуске хватает встроенных настроек, а API применяет миграции автоматически. Для существующего тома PostgreSQL сохраните его `POSTGRES_DB`, `POSTGRES_USER` и `POSTGRES_PASSWORD` в корневом `.env`.

Оба лимита задаются в корневом `.env`: `MAX_FILE_MIB` — размер одного файла в МиБ (от 1 до 1024, по умолчанию 25), `MAX_NOTE_CHARS` — длина заметки в Unicode code points (положительное целое число, по умолчанию 10 000). Например:

```dotenv
MAX_FILE_MIB=50
MAX_NOTE_CHARS=20000
```

После изменения выполните `docker compose -f docker-compose.local.yml up -d api`. Compose передаёт значения API, а интерфейс получает их через `/api/config`. Фронтенд пересобирать не нужно. Если значение задано также в окружении оболочки, оно имеет приоритет над `.env`. Лимит подписи к файлу остаётся отдельным: 500 символов.

Проверить API можно через Vite. Smoke-тест использует Bash, `curl` и Python 3 и создаёт тестовые аккаунты, заметку и файл.

```bash
curl -fsS http://localhost:5173/api/health
bash scripts/smoke.sh
```

Команда `docker compose -f docker-compose.local.yml down` останавливает сервисы и сохраняет тома.

## Локальная разработка

Для запуска Go и Vite напрямую нужны Go 1.25+, Node.js 22+ и запущенный PostgreSQL. Скопируйте [`backend/.env.example`](backend/.env.example) в `backend/.env` и укажите свой `DATABASE_URL`. При необходимости настройте порт Vite и адрес API в `frontend/.env` по [шаблону](frontend/.env.example).

```bash
# Терминал 1 — backend
cd backend
go run ./cmd/server
```

```bash
# Терминал 2 — frontend
cd frontend
npm ci
npm run dev
```

По умолчанию Vite работает на `http://localhost:5173` и направляет `/api` и WebSocket на `http://localhost:8080`. Если измените адрес страницы, обновите `PUBLIC_ORIGIN` в `backend/.env`. В Windows PowerShell команды `npm` можно запускать через `npm.cmd`.

Тесты API запускаются командой `go test ./...` из `backend`, проверка сборки интерфейса — командой `npm run build` из `frontend`.

## Установка приложения (PWA)

Откройте Shared по HTTPS. В Chrome и Edge выберите «Установить» в приложении или в меню браузера. На iPhone и iPad в Safari откройте «Поделиться» → «На экран „Домой“», на macOS в Safari — «Файл» → «Добавить в Dock».

После первого запуска с подключением интерфейс Shared открывается и офлайн. Вход, загрузка файлов и сохранение записей требуют соединения с сервером. Уже открытые заметки доступны в памяти текущего окна. Сессия и содержимое записей и файлов хранятся вне кэша PWA. Новая версия применяется после закрытия всех открытых окон и вкладок Shared.

Для локальной проверки PWA выполните `npm run build`, затем `npm run preview` из `frontend` и откройте `http://localhost:4173`. Service worker подключается в сборке, которую обслуживает preview.

## Развёртывание в prod

Системный Nginx раздаёт сборку из `/var/www/shared` и проксирует `/api` и WebSocket на `127.0.0.1:18080`. Go API и PostgreSQL работают в Docker Compose. База доступна внутри Docker-сети.

Скопируйте [`.env.example`](.env.example) в `.env`. Замените `shared.example.com` своим доменом в `PUBLIC_ORIGIN` и задайте `POSTGRES_PASSWORD`, например результат `openssl rand -hex 32`. Для существующего тома используйте его текущие учётные данные и имя проекта Compose.

```bash
chmod 600 .env
bash scripts/deploy.sh
```

Для существующего сервера **до слияния и первого деплоя этой версии** подготовьте `.env`, сохранив старый `.env.prod` для предыдущей версии скрипта:

```bash
# Из корня проекта; если .env уже есть, сначала проверьте его содержимое вручную.
test ! -e .env && cp -p .env.prod .env
```

После успешного деплоя старый `.env.prod` можно удалить, если он больше не используется другими скриптами. Не меняйте существующие параметры базы данных и имя проекта Compose при переходе.

Чтобы изменить лимиты в production, отредактируйте `.env` и пересоздайте API:

```bash
docker compose -f docker-compose.prod.yml up -d api
```

Новое значение интерфейс получит при следующем обновлении конфигурации, например при повторном открытии страницы. Если лимит уменьшен, старые заметки и файлы не удаляются, но слишком длинную заметку потребуется сократить перед сохранением. Открытые страницы могут временно показывать старый лимит; API всегда применяет текущий. При увеличении лимитов проверьте `client_max_body_size` в действующем конфиге Nginx: он ограничивает размер всего HTTP-запроса, включая multipart-данные или JSON, и при необходимости должен быть увеличен вручную.

Если Nginx раздаёт фронтенд из другого каталога, передайте путь через `SHARED_DOCROOT`.

При ручном запуске скрипт собирает приложение на VPS. В режиме CI скрипт получает путь к готовой сборке фронтенда и ссылку на образ API по digest, запускает сервисы из `docker-compose.prod.yml` и публикует статику после проверки готовности API.

При первом развёртывании установите [конфиг Nginx](deploy/nginx/shared.conf), укажите свой домен в `server_name` и проверьте настройки перед перезагрузкой. Для существующего сайта перенесите настройки `/sw.js`, `/manifest.webmanifest` и `/icons/` в HTTPS-конфиг, сохранив настройки TLS. При смене порта API сопоставьте `API_HOST_PORT` с `proxy_pass`. Если задан `SHARED_DOCROOT`, укажите тот же каталог в директиве `root`.

Пример ниже рассчитан на Debian и Ubuntu. В другой системе поместите файл в каталог, который Nginx подключает из блока `http`.

```bash
sudo install -m 0644 deploy/nginx/shared.conf /etc/nginx/sites-available/shared
sudoedit /etc/nginx/sites-available/shared
sudo ln -s /etc/nginx/sites-available/shared /etc/nginx/sites-enabled/shared
sudo nginx -t && sudo systemctl reload nginx
```

Когда DNS указывает на сервер и открыты порты 80 и 443, выпустите сертификат через Certbot с плагином Nginx и проверьте API. В командах ниже укажите тот же домен, что и в `PUBLIC_ORIGIN` и `server_name`.

```bash
sudo certbot --nginx --redirect -d shared.example.com
curl -fsS https://shared.example.com/api/health
```

После применения HTTPS-конфига и публикации сборки проверьте ответы `200` и типы файлов PWA.

```bash
curl -fsSI https://shared.example.com/sw.js
curl -fsSI https://shared.example.com/manifest.webmanifest
curl -fsSI https://shared.example.com/icons/app-192.png
```

Ожидаемые `Content-Type` по порядку — `application/javascript`, `application/manifest+json` и `image/png`.

Резервная копия данных должна включать PostgreSQL и том `uploads`.

### CI/CD через GitHub Actions

Workflow [CI/CD](.github/workflows/ci-cd.yml) проверяет изменения на PR в `main` и при обновлении `main`. Если изменились бэкенд, фронтенд или инфраструктура, параллельно выполняются тесты, затем параллельно собираются оба компонента. После успешной сборки `main` GitHub Actions сохраняет `frontend/dist` как артефакт, публикует образ API в `ghcr.io/<владелец>/<репозиторий>-api:<коммит>` и запускает деплой. Если изменились только документы, сборка и деплой пропускаются. На PR образ API собирается для проверки, но не публикуется. Развёртывание настройки системного Nginx по-прежнему выполняется вручную.

На VPS Docker скачивает образ по digest, а GitHub Actions передаёт готовый фронтенд для публикации в действующий каталог Nginx. Для GHCR используется временный `GITHUB_TOKEN` текущего запуска. Переменные и секреты SSH ниже подходят для этой схемы. Для повторного запуска выберите **Actions → CI/CD → Run workflow** и ветку `main`: ручной запуск выполняет сборку и деплой независимо от изменённых файлов.

Перед первым обновлением `main` откройте **Settings → Environments**, создайте окружение `production` и в **Deployment branches and tags** разрешите деплой только с ветки `main`. Добавьте переменные и секреты в это окружение. [Настройка окружений GitHub](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

| Переменная | Значение |
| --- | --- |
| `DEPLOY_HOST` | DNS-имя или IP VPS для SSH |
| `DEPLOY_USER` | SSH-пользователь с доступом к Docker и возможностью запускать команды публикации через `sudo` без пароля |
| `DEPLOY_PATH` | Абсолютный путь к существующей рабочей копии Shared на VPS |
| `DEPLOY_URL` | Публичный HTTPS-адрес Shared, совпадающий с `PUBLIC_ORIGIN` |
| `SHARED_DOCROOT` | Каталог раздачи Nginx, если используется путь, отличный от `/var/www/shared` |

| Секрет | Значение |
| --- | --- |
| `DEPLOY_SSH_KEY` | Приватный ключ, созданный для входа GitHub Actions на VPS |
| `DEPLOY_KNOWN_HOSTS` | Строка `<DEPLOY_HOST> ssh-ed25519 <ключ>`. Возьмите тип и публичную часть хост-ключа из `/etc/ssh/ssh_host_ed25519_key.pub` в уже доверенной сессии на VPS |

Создайте отдельный ключ для GitHub Actions на своём компьютере.

```bash
ssh-keygen -t ed25519 -C shared-actions -N '' -f ~/.ssh/shared_actions
```

Добавьте содержимое `~/.ssh/shared_actions.pub` отдельной строкой в `authorized_keys` пользователя `DEPLOY_USER` на VPS. В `DEPLOY_SSH_KEY` сохраните содержимое `~/.ssh/shared_actions`.

В существующей копии под пользователем деплоя проверьте, что `git ls-remote origin refs/heads/main` выполняется без запроса пароля. Публичный репозиторий можно читать через HTTPS. Для приватного репозитория используйте отдельный GitHub Deploy key на VPS с доступом только на чтение.

Рабочая копия на VPS должна быть чистой и находиться на ветке `main`. Workflow последовательно обрабатывает запуски для `main`, обновляет рабочую копию до проверенного коммита и запускает штатный деплой с действующим `.env`. После публикации GitHub Actions проверяет публичный API и манифест PWA и сравнивает опубликованный service worker с файлом из артефакта.

Для ручного обновления из SSH используйте `git pull --ff-only origin main` и `bash scripts/deploy.sh` в той же рабочей копии в паузе между автоматическими деплоями.

## Документация

- [Архитектура](docs/ARCHITECTURE.md)
- [HTTP API и WebSocket](docs/API.md)
- [Как изучать backend](docs/LEARNING_PATH.md)
