FROM busybox:1.37.0

WORKDIR /www
COPY LumaForge.html /www/index.html
COPY css/*.css /www/css/
COPY js/*.js /www/js/
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=3s --retries=3 \
  CMD ["busybox", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
CMD ["busybox", "httpd", "-f", "-p", "8080", "-h", "/www"]
