ALTER TABLE "Order" ADD COLUMN workspace TEXT NOT NULL DEFAULT 'demo' CHECK (workspace IN ('demo', 'practice'));
--> statement-breakpoint
UPDATE "Order" SET workspace = 'practice' WHERE imported = 0;
--> statement-breakpoint
CREATE INDEX Order_workspace_archivedAt_idx ON "Order"(workspace, archivedAt);
