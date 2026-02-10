-- AlterTable
ALTER TABLE "products" ADD COLUMN     "order_date" DATE,
ADD COLUMN     "order_qty" DECIMAL(18,4) NOT NULL DEFAULT 0;
