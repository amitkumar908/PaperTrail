ALTER TABLE "Order" ADD COLUMN archivedAt TEXT;
--> statement-breakpoint
ALTER TABLE OrderEvent ADD COLUMN detail TEXT;
--> statement-breakpoint
CREATE INDEX Order_archivedAt_idx ON "Order"(archivedAt);
