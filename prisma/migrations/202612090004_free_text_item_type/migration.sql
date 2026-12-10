BEGIN;

ALTER TABLE "Item" ADD COLUMN "categoryId" TEXT,
  ADD COLUMN "typeName" TEXT,
  ADD COLUMN "typeNameEn" TEXT;

UPDATE "Item" AS item
SET "categoryId" = product_type."categoryId",
    "typeName" = product_type."zh",
    "typeNameEn" = product_type."en"
FROM "ProductType" AS product_type
WHERE item."typeId" = product_type."id";

ALTER TABLE "Item" ALTER COLUMN "categoryId" SET NOT NULL,
  ALTER COLUMN "typeName" SET NOT NULL,
  ADD CONSTRAINT "Item_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  DROP CONSTRAINT "Item_typeId_fkey",
  DROP COLUMN "typeId";

CREATE INDEX "Item_categoryId_idx" ON "Item"("categoryId");

UPDATE "Category"
SET "zh" = '数码设备与配件', "en" = 'Tech & Accessories'
WHERE "slug" = 'tech' AND "zh" = '数码配件' AND "en" = 'Tech Accessories';

COMMIT;
