FROM nginx
COPY nginx.base.conf /etc/nginx/nginx.conf
COPY nginx.default.conf /etc/nginx/conf.d/default.conf
COPY nginx.log-level.conf.template /etc/nginx/templates/log-level.conf.template
# debug logs the requests for piano sounds too
ENV LOG_LEVEL=info
COPY ./dist/ /usr/share/nginx/html
