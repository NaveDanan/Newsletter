# syntax=docker/dockerfile:1.7

FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS node-build

FROM node-build AS build-deps
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY docker/runtime/package.json ./docker/runtime/package.json
RUN pnpm install --frozen-lockfile

FROM build-deps AS frontend-build
COPY index.html ./
COPY public ./public
COPY src ./src
COPY components.json ./
COPY eslint.config.js ./
COPY tsconfig.app.json ./
COPY tsconfig.json ./
COPY tsconfig.node.json ./
COPY vite.config.ts ./

RUN pnpm build

FROM build-deps AS runtime-deps
RUN pnpm --filter newsletter-runtime deploy --prod /runtime

FROM golang:1.27.5-alpine3.24@sha256:b06f2e2c1335c73a9a528db388690cf5190e2d93d1352bfe962ddd2cfc21b968 AS pocketbase-build
WORKDIR /src
ENV CGO_ENABLED=0 GOTOOLCHAIN=local
ADD --checksum=sha256:f5ed3d708d1598b9c8b2bbf07e0f1bfd9f4f6235a3157013a9a889d5081147e1 \
    https://codeload.github.com/pocketbase/pocketbase/tar.gz/refs/tags/v0.40.6 /tmp/pocketbase.tar.gz
COPY docker/pocketbase/ /tmp/pocketbase-thumbnail/
# Use the Go image codecs and scaler for thumbnails and bring in the x/net fixes.
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
  apk add --no-cache patch \
  && tar -xzf /tmp/pocketbase.tar.gz --strip-components=1 \
  && patch -p1 < /tmp/pocketbase-thumbnail/thumbnail.patch \
  && cp /tmp/pocketbase-thumbnail/*.go tools/filesystem/ \
  && go mod edit -droprequire github.com/disintegration/imaging \
  && go get golang.org/x/net@v0.62.0 \
  && go mod tidy \
  && go test -mod=readonly ./tools/filesystem -run 'TestFilesystemCreateThumb|TestNewsletterThumbnail' \
  && go build -mod=readonly -trimpath \
      -ldflags='-s -w -X github.com/pocketbase/pocketbase.Version=0.40.6' \
      -o /out/pocketbase ./examples/base

FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS alpine-base

# Alpine still packages Poppler 25.12. Build the maintained local-file renderer.
FROM alpine-base AS pdf-build
WORKDIR /src
RUN apk add --no-cache brotli-dev cmake fontconfig-dev freetype-dev g++ lcms2-dev \
      libjpeg-turbo-dev libpng-dev ninja openjpeg-dev pkgconf tiff-dev zlib-dev
ADD --checksum=sha256:1c15f3b4ce790e30bc3c4d32d98efb068a4d48701820ea377d257ced083be024 \
    https://poppler.freedesktop.org/poppler-26.12.0.tar.xz /tmp/poppler.tar.xz
RUN tar -xJf /tmp/poppler.tar.xz --strip-components=1 \
  && cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/usr \
      -DBUILD_SHARED_LIBS=OFF -DBUILD_MANUAL_TESTS=OFF -DENABLE_BOOST=OFF \
      -DENABLE_CPP=OFF -DENABLE_GLIB=OFF -DENABLE_GPGME=OFF -DENABLE_HARFBUZZ=OFF \
      -DENABLE_LIBCURL=OFF -DENABLE_NSS3=OFF -DENABLE_QT5=OFF -DENABLE_QT6=OFF \
  && cmake --build build --target pdftoppm --parallel 4 \
  && strip build/utils/pdftoppm

FROM alpine-base AS runtime
WORKDIR /app

RUN apk upgrade --no-cache \
  && apk add --no-cache \
      curl \
      font-liberation \
      font-noto \
      font-noto-cjk \
      fontconfig \
      freetype \
      lcms2 \
      libjpeg-turbo \
      libpng \
      libstdc++ \
      libreoffice-impress \
      nginx \
      openjpeg \
      poppler-data \
      sqlite \
      tiff \
      tini \
      ttf-dejavu

# Alpine's headless LibreOffice startup needs the Writer package alongside Impress.
RUN apk add --no-cache imagemagick imagemagick-heic imagemagick-jp2 \
      imagemagick-jpeg imagemagick-jxl imagemagick-openexr \
      imagemagick-svg imagemagick-tiff imagemagick-webp libreoffice-writer \
  && soffice --headless --version

COPY --from=node-build /usr/local/bin/node /usr/local/bin/node
COPY --from=node-build /usr/local/LICENSE /usr/local/share/licenses/nodejs/LICENSE
COPY --from=pdf-build /src/build/utils/pdftoppm /usr/local/bin/pdftoppm
COPY --from=pdf-build /src/COPYING /usr/local/share/licenses/poppler/COPYING
COPY --from=runtime-deps /runtime/node_modules ./node_modules
COPY package.json LICENSE ./
COPY scripts/pocketbase/ ./scripts/pocketbase/
COPY scripts/ensure-pocketbase-admin.mjs \
     scripts/migrate-pocketbase-data.mjs \
     scripts/repair-imported-newsletter-dates.mjs \
     scripts/set-pocketbase-user-role.mjs \
     scripts/setup-pocketbase-collections.mjs \
     scripts/sync-navigation-dropdowns.mjs \
     scripts/sync-pocketbase-app-schema.mjs \
     scripts/sync-pocketbase-mail-settings.mjs \
     scripts/sync-pocketbase-oidc-settings.mjs \
     scripts/sync-pocketbase-users-schema.mjs ./scripts/
COPY docker/entrypoint.sh ./docker/
COPY docker/imagemagick/ ./docker/imagemagick/
COPY docker/imagemagick-email/ ./docker/imagemagick-email/
COPY pb_hooks /opt/pocketbase/pb_hooks
COPY --from=frontend-build /app/dist /usr/share/nginx/html
COPY --from=pocketbase-build /out/pocketbase /opt/pocketbase/pocketbase
COPY --from=pocketbase-build /src/CHANGELOG.md /src/LICENSE.md /opt/pocketbase/

RUN chmod +x /app/docker/entrypoint.sh /opt/pocketbase/pocketbase \
  && mkdir -p /run/nginx /var/lib/nginx/tmp/client_body /pb_data /opt/pocketbase/pb_migrations \
  && rm -f /etc/nginx/http.d/default.conf

COPY docker/nginx.conf /etc/nginx/http.d/default.conf

EXPOSE 8080 8090

VOLUME ["/pb_data"]

ENTRYPOINT ["/sbin/tini", "--", "/app/docker/entrypoint.sh"]
