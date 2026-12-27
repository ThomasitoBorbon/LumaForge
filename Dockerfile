FROM node:22-alpine
WORKDIR /www
COPY LumaForge.html server.cjs ./
COPY css/*.css ./css/
COPY js/*.js ./js/
ENV LUMAFORGE_BIND_IP=0.0.0.0 LUMAFORGE_PORT=8080
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=3s --retries=3 \
  CMD ["busybox", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
CMD ["node", "server.cjs"]
