BEGIN TRANSACTION READ ONLY;

SELECT 'PurchaseOrder' AS "bảng", count(*) AS "chưa kết thúc", string_agg("id", ', ') AS "mã"
  FROM "PurchaseOrder" WHERE "chain" = :'chain'
   AND "status" IN ('PLACED', 'CHECKING', 'EXECUTING')
UNION ALL
SELECT 'TokenRequest', count(*), string_agg("id", ', ')
  FROM "TokenRequest" WHERE "chain" = :'chain'
   AND "status" IN ('PENDING', 'EXECUTING')
UNION ALL
SELECT 'Txn', count(*), string_agg("id", ', ')
  FROM "Txn" WHERE "chain" = :'chain'
   AND "status" IN ('PENDING')
UNION ALL
SELECT 'DistributionPeriod', count(*), string_agg("periodKey", ', ')
  FROM "DistributionPeriod" WHERE "chain" = :'chain'
   AND ("status" IN ('OPENING', 'OPEN', 'DISTRIBUTING')
        OR "vaultCloseStatus" IN ('PENDING', 'SENT', 'CONFLICT'))
UNION ALL
SELECT 'DistributionPayout', count(*), string_agg(p."id", ', ')
  FROM "DistributionPayout" p JOIN "DistributionPeriod" d ON d."id" = p."periodId" WHERE d."chain" = :'chain'
   AND p."status" IN ('PENDING', 'SENT', 'FAILED')
UNION ALL
SELECT 'KeeperRun', count(*), string_agg("jobName" || ' ' || "periodKey", ', ')
  FROM "KeeperRun"
 WHERE "status" IN ('RUNNING')
UNION ALL
SELECT 'WithdrawRequest', count(*), string_agg("id", ', ')
  FROM "WithdrawRequest" WHERE "chain" = :'chain'
   AND "status" IN ('PAYOUT_SENDING', 'PAYOUT_SENT', 'PAYOUT_SET', 'PAYOUT_REVIEW', 'SENDING', 'SENT', 'NEEDS_REVIEW');

SELECT "tokenSymbol", "chain", "contractAddress",
       lower("contractAddress") = lower(:'token') AS "khớp address book",
       "issuedAt" IS NULL AS "chưa phát hành"
  FROM "Project" WHERE "tokenSymbol" = 'WPT' AND "chain" = :'chain';

SELECT "key", "value" FROM "SystemConfig" WHERE "key" = 'wpt.issue_price_vnd.' || :'chain';

SELECT count(*) AS "số vai", string_agg("name", ', ' ORDER BY "name") AS "vai" FROM "Role";

ROLLBACK;
