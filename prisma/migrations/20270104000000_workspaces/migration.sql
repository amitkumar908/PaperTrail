ALTER TABLE "Order" ADD COLUMN workspace TEXT NOT NULL DEFAULT 'demo' CHECK (workspace IN ('demo', 'practice'));
UPDATE "Order" SET workspace = 'practice' WHERE imported = 0;
CREATE INDEX Order_workspace_archivedAt_idx ON "Order"(workspace, archivedAt);
