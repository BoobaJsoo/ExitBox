CREATE TABLE "AfterSaleCase" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "resolution" TEXT,
  CONSTRAINT "AfterSaleCase_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AfterSaleCase_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "after_sales_resolution_metadata" CHECK (("resolvedAt" IS NULL) = ("resolution" IS NULL))
);
CREATE UNIQUE INDEX "AfterSaleCase_orderId_key" ON "AfterSaleCase"("orderId");
