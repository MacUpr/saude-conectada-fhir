#!/bin/bash
set -e
# Banco dedicado ao Keycloak. Manter o IdP no mesmo banco da aplicação
# misturaria dezenas de tabelas de identidade com as tabelas clínicas.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
  CREATE DATABASE keycloak;
  GRANT ALL PRIVILEGES ON DATABASE keycloak TO $POSTGRES_USER;
EOSQL
