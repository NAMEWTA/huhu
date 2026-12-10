FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git libatomic1 openssh-client && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/huhu
COPY . .
ENV HOME=/var/lib/huhu HUHU_STATE_DIR=/var/lib/huhu
USER 1000:1000
RUN /opt/huhu/bin/huhu --version
EXPOSE 8080
ENTRYPOINT ["/opt/huhu/bin/huhu"]
CMD ["serve", "--vault", "/vault", "--listen", "0.0.0.0:8080"]
