#!/usr/bin/env bash
set -euo pipefail

if [[ ${LUNARHRS_TEST_DISPOSABLE:-} != 1 ]]; then
  echo 'Run only after the Auth tests on a disposable local Supabase stack.' >&2
  exit 1
fi

db=(docker exec supabase_db_lunarhours)
role=supabase_admin
restore_db=lunarhrs_restore_$(date +%s)_$$
count_users=$("${db[@]}" psql -XAt -U "$role" -d postgres -c 'select count(*) from auth.users')
if (( count_users == 0 )); then
  echo 'Run the Auth suite first so the restore includes synthetic accounts.' >&2
  exit 1
fi

"${db[@]}" createdb -U "$role" -T template0 "$restore_db"
trap '"${db[@]}" dropdb -U "$role" "$restore_db"' EXIT
"${db[@]}" pg_dump -U "$role" -Fc postgres |
  docker exec -i supabase_db_lunarhours pg_restore --exit-on-error -U "$role" -d "$restore_db"

# Compare the entire rows without logging passwords, personal data or hashes.
for relation in auth.users auth.identities auth.mfa_factors public.profiles public.time_entries public.stock_products public.stock_movements public.monthly_weights pg_policies; do
  sql="select count(*), coalesce(md5(string_agg(digest, ',' order by digest)), 'empty')
       from (select md5(to_jsonb(t)::text) as digest from $relation t) s"
  source_result=$("${db[@]}" psql -XAt -v ON_ERROR_STOP=1 -U "$role" -d postgres -c "$sql")
  restored_result=$("${db[@]}" psql -XAt -v ON_ERROR_STOP=1 -U "$role" -d "$restore_db" -c "$sql")
  if [[ "$source_result" != "$restored_result" ]]; then
    echo "$relation differs after restore" >&2
    exit 1
  fi
  echo "$relation matched after restore"
done
