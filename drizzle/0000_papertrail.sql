-- CreateTable
CREATE TABLE "Order" (
    "reference" TEXT NOT NULL PRIMARY KEY,
    "customerName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "receivedOn" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "stageSince" TEXT NOT NULL,
    "neededBy" TEXT,
    "heldFrom" TEXT,
    "holdReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderReference" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldStage" TEXT NOT NULL,
    "newStage" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "heldFrom" TEXT,
    "holdReason" TEXT,
    CONSTRAINT "OrderEvent_orderReference_fkey" FOREIGN KEY ("orderReference") REFERENCES "Order" ("reference") ON DELETE RESTRICT ON UPDATE CASCADE
);
--> statement-breakpoint
-- CreateIndex
CREATE INDEX "OrderEvent_orderReference_id_idx" ON "OrderEvent"("orderReference", "id");