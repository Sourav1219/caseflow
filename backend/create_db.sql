-- Run as a PostgreSQL superuser, choosing the password on the command line (it never goes in a file):
--   psql -U postgres -v db_password='choose-a-password' -f backend/create_db.sql
-- Use the same password in backend/.env (DB_PASSWORD).
CREATE USER caseflow_user WITH PASSWORD :'db_password';
CREATE DATABASE caseflow_db OWNER caseflow_user ENCODING 'UTF8';
GRANT ALL PRIVILEGES ON DATABASE caseflow_db TO caseflow_user;

\connect caseflow_db
-- PostgreSQL 15+ no longer lets ordinary users create tables in schema public.
ALTER SCHEMA public OWNER TO caseflow_user;
GRANT ALL ON SCHEMA public TO caseflow_user;

-- Django's test runner creates a throwaway database, which needs this:
ALTER USER caseflow_user CREATEDB;
