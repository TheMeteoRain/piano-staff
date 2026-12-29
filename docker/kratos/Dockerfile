# Ory Kratos, the sign-in server, with its data in Turso (turso.go):
#   docker build -t musical-sight-kratos docker/kratos
# Raising KRATOS: build, migrate, then `node docker/kratos/try.mjs`.
FROM golang:1.26-trixie AS build
ARG KRATOS=v26.2.0
ARG TURSO_DRIVER=v0.0.0-20260528064733-9d5d30a29a60
WORKDIR /src
RUN git clone -q --depth 1 -b ${KRATOS} https://github.com/ory/kratos.git .
COPY turso.go oryx/sqlcon/error_nosqlite.go
COPY whoami.patch .
RUN git apply whoami.patch
RUN go mod edit -require=github.com/tursodatabase/libsql-client-go@${TURSO_DRIVER} \
  && (cd oryx && go mod edit -require=github.com/tursodatabase/libsql-client-go@${TURSO_DRIVER})
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
  CGO_ENABLED=0 GOFLAGS=-mod=mod go build -trimpath -ldflags="-s -w -X github.com/ory/kratos/driver/config.Version=${KRATOS}" -o /kratos .

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /kratos /usr/bin/kratos
# picks the dialect; the database is TURSO_URL. lock=false: Kratos's own lock
# for SQLite and the turns in turso.go would wait for each other
ENV DSN=sqlite:///turso?_fk=true&lock=false SQA_OPT_OUT=true
ENTRYPOINT ["kratos"]
CMD ["serve"]
