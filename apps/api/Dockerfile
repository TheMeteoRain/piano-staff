# The API's production image: docker build apps/api
FROM rust:1.99-trixie AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release --locked

# has a shell-less runtime with CA certificates, and a user that isn't root
FROM gcr.io/distroless/cc-debian13:nonroot
COPY --from=build /src/target/release/musical-sight-api /usr/local/bin/
ENV BIND=0.0.0.0:8787
# the scores of Shared, mounted from the host
ENV SHARED_DIR=/shared
EXPOSE 8787
ENTRYPOINT ["musical-sight-api"]
