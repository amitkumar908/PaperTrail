ALTER TABLE "Order" ADD COLUMN archivedAt TEXT;
ALTER TABLE OrderEvent ADD COLUMN detail TEXT;
CREATE INDEX Order_archivedAt_idx ON "Order"(archivedAt);
