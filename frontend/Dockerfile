FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf

COPY templates/ /usr/share/nginx/html/templates/

COPY static/ /usr/share/nginx/html/static/

EXPOSE 80