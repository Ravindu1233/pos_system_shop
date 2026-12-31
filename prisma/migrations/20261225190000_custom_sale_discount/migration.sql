ALTER TABLE "Order" ADD COLUMN "customDiscountType" "DiscountType";
ALTER TABLE "Order" ADD COLUMN "customDiscountValue" INTEGER;
ALTER TABLE "Order" ADD COLUMN "customDiscountAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "customDiscountReason" TEXT;
