ALTER TABLE "Order" ADD COLUMN imported BOOLEAN NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE "Order" ADD COLUMN createKey TEXT;
--> statement-breakpoint
ALTER TABLE "Order" ADD COLUMN createDigest TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX Order_createKey_key ON "Order"(createKey);
