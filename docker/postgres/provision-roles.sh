#!/bin/sh
set -eu

export PGPASSWORD="$(cat /run/cinema-db/password)"
export API_DB_PASSWORD="$(cat /run/cinema-db/api)"
export PAYMENT_DB_PASSWORD="$(cat /run/cinema-db/payment)"
export NOTIFICATION_DB_PASSWORD="$(cat /run/cinema-db/notification)"

psql -v ON_ERROR_STOP=1 -h postgres -U "${POSTGRES_USER}" -d postgres <<'SQL'
\getenv api_password API_DB_PASSWORD
\getenv payment_password PAYMENT_DB_PASSWORD
\getenv notification_password NOTIFICATION_DB_PASSWORD
SELECT 'CREATE ROLE ' || quote_ident(role_name) || ' LOGIN'
FROM (VALUES ('cinema_api_app'), ('cinema_payment_app'), ('cinema_notification_app')) AS r(role_name)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name)
\gexec
ALTER ROLE cinema_api_app PASSWORD :'api_password';
ALTER ROLE cinema_payment_app PASSWORD :'payment_password';
ALTER ROLE cinema_notification_app PASSWORD :'notification_password';

REVOKE CONNECT ON DATABASE cinema_api, cinema_payment, cinema_notification,
  cinema_api_test, cinema_payment_test, cinema_notification_test FROM PUBLIC;
ALTER DATABASE cinema_api OWNER TO cinema_api_app;
ALTER DATABASE cinema_api_test OWNER TO cinema_api_app;
ALTER DATABASE cinema_payment OWNER TO cinema_payment_app;
ALTER DATABASE cinema_payment_test OWNER TO cinema_payment_app;
ALTER DATABASE cinema_notification OWNER TO cinema_notification_app;
ALTER DATABASE cinema_notification_test OWNER TO cinema_notification_app;
SQL
