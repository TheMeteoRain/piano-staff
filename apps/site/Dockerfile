# The marketing page: docker build --build-arg VERSION=1.0.0 apps/site
FROM nginx:alpine
COPY public /usr/share/nginx/html
# the release whose files it offers, with or without the tag's v
ARG VERSION
RUN test -n "$VERSION" && sed -i "s/__VERSION__/${VERSION#v}/g" /usr/share/nginx/html/index.html
