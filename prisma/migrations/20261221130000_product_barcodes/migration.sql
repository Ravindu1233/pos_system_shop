ALTER TABLE "Item" ADD COLUMN "barcode" TEXT;

CREATE UNIQUE INDEX "Item_shopId_barcode_key" ON "Item"("shopId", "barcode");
