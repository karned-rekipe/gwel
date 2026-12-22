FROM quay.io/keycloak/keycloak@sha256:b80a48090594367bd8cf6fe2019466ac4ea49de4d0830fb2a43256eda37b18f5

LABEL org.opencontainers.image.title="Rekipe Keycloak theme" \
      org.opencontainers.image.description="Keycloak 26.5.1 with the native Rekipe login theme"

COPY --chown=1000:0 keycloak-theme/theme/rekipe /opt/keycloak/themes/rekipe
COPY --chown=1000:0 public/brand/tokens.css /opt/keycloak/themes/rekipe/login/resources/css/tokens.css
COPY --chown=1000:0 public/brand/karned-icon.svg /opt/keycloak/themes/rekipe/login/resources/img/karned-icon.svg
COPY --chown=1000:0 public/favicon.ico /opt/keycloak/themes/rekipe/login/resources/img/favicon.ico
COPY --chown=1000:0 public/brand/manrope-12.woff2 /opt/keycloak/themes/rekipe/login/resources/fonts/manrope-latin.woff2
COPY --chown=1000:0 public/brand/fraunces-9.woff2 /opt/keycloak/themes/rekipe/login/resources/fonts/fraunces-latin.woff2
COPY --chown=1000:0 public/brand/manrope-OFL.txt /opt/keycloak/themes/rekipe/login/resources/fonts/manrope-OFL.txt
COPY --chown=1000:0 public/brand/fraunces-OFL.txt /opt/keycloak/themes/rekipe/login/resources/fonts/fraunces-OFL.txt
