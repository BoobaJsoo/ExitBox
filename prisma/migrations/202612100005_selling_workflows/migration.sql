ALTER TABLE "SaleRequest" ADD COLUMN "termsVersion" TEXT, ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
  ADD CONSTRAINT "SaleRequest_terms_check" CHECK (("termsVersion" IS NULL) = ("termsAcceptedAt" IS NULL));
ALTER TABLE "Item" ADD COLUMN "quantity" INTEGER, ADD COLUMN "bestBefore" TIMESTAMP(3), ADD COLUMN "withdrawnAt" TIMESTAMP(3),
  ADD CONSTRAINT "Item_clearance_quantity_check" CHECK ("quantity" IS NULL OR ("service" = 'BUYBACK' AND "quantity" BETWEEN 1 AND 99));
ALTER TABLE "Consignment" ADD COLUMN "firstPublishedAt" TIMESTAMP(3);
ALTER TABLE "ExpiryTask" ADD COLUMN "automaticAmount" INTEGER,
  ADD CONSTRAINT "ExpiryTask_automatic_amount_check" CHECK ("automaticAmount" IS NULL OR "automaticAmount" > 0);
CREATE TABLE "ImagePayload" ("id" TEXT NOT NULL PRIMARY KEY, "bytes" BYTEA NOT NULL);
