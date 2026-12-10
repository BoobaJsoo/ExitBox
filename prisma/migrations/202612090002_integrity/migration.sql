ALTER TABLE "Quote" ADD CONSTRAINT "quote_amounts" CHECK (
  "price" > 0 AND "minimum" BETWEEN 0 AND "price" AND "fee" >= 0
  AND "commissionBps" BETWEEN 0 AND 10000 AND "durationDays" >= 0
  AND ("guarantee" IS NULL OR "guarantee" > 0));
ALTER TABLE "Inventory" ADD CONSTRAINT "inventory_custody_location" CHECK (("custody" = 'STORED') = ("locationId" IS NOT NULL));
ALTER TABLE "Asset" ADD CONSTRAINT "asset_scope" CHECK (
  ("kind" = 'PAYMENT' AND "orderId" IS NOT NULL AND "itemId" IS NULL)
  OR ("kind" <> 'PAYMENT' AND "itemId" IS NOT NULL AND "orderId" IS NULL));
ALTER TABLE "Listing" ADD CONSTRAINT "listing_positive_price" CHECK ("price" > 0);
ALTER TABLE "Order" ADD CONSTRAINT "order_amounts" CHECK ("subtotal" > 0 AND "deliveryFee" >= 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "order_line_amounts" CHECK ("price" > 0 AND "commission" >= 0 AND "fee" >= 0 AND "price" >= "commission" + "fee");
ALTER TABLE "Settlement" ADD CONSTRAINT "settlement_amount" CHECK ("amount" >= 0);
ALTER TABLE "Settlement" ADD CONSTRAINT "settlement_payment_metadata" CHECK (
  ("paidAt" IS NULL AND "paidById" IS NULL AND "reference" IS NULL)
  OR ("paidAt" IS NOT NULL AND "paidById" IS NOT NULL AND "reference" IS NOT NULL));
ALTER TABLE "Payment" ADD CONSTRAINT "payment_amount" CHECK ("amount" > 0);
ALTER TABLE "Refund" ADD CONSTRAINT "refund_amount" CHECK ("amount" > 0);
ALTER TABLE "Acquisition" ADD CONSTRAINT "acquisition_amount" CHECK ("amount" > 0);
ALTER TABLE "Slot" ADD CONSTRAINT "slot_capacity" CHECK ("capacity" > 0);
ALTER TABLE "Location" ADD CONSTRAINT "location_capacity" CHECK ("capacity" > 0);
ALTER TABLE "Consignment" ADD CONSTRAINT "consignment_dates" CHECK ("expiresAt" > "startsAt");
