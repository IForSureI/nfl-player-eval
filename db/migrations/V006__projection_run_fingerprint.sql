-- V006: a fingerprint per projection run, so re-running the ETL on unchanged data reuses the
-- existing run instead of adding a duplicate. Runs created before this script keep NULL.

ALTER TABLE dbo.projection_run ADD fingerprint CHAR(64) NULL;
GO

CREATE UNIQUE INDEX UX_projection_run_fingerprint ON dbo.projection_run (fingerprint) WHERE fingerprint IS NOT NULL;
GO
