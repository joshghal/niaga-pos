-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('tunai', 'kredit', 'credit_card', 'debit_card', 'transfer');

-- CreateEnum
CREATE TYPE "PurchaseType" AS ENUM ('tunai', 'kredit', 'konversi');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('lunas', 'belum_lunas');

-- CreateEnum
CREATE TYPE "GiroStatus" AS ENUM ('belum_cair', 'cair', 'tolak');

-- CreateEnum
CREATE TYPE "CashDirection" AS ENUM ('masuk', 'keluar');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('super_admin', 'admin', 'cashier', 'warehouse', 'sales_rep', 'viewer');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "uid" VARCHAR(50) NOT NULL,
    "full_name" VARCHAR(200) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'cashier',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" SERIAL NOT NULL,
    "role" "UserRole" NOT NULL,
    "resource" VARCHAR(100) NOT NULL,
    "action" VARCHAR(50) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_permission_overrides" (
    "id" SERIAL NOT NULL,
    "user_id" UUID NOT NULL,
    "resource" VARCHAR(100) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "parent_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "barcode" VARCHAR(100),
    "unit" VARCHAR(50) NOT NULL,
    "category_id" INTEGER,
    "product_group" VARCHAR(100),
    "purchase_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cost_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "margin" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "stock_actual" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "min_sell_qty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "min_stock" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "max_stock" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "cubication" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "commission" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "service_fee" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "is_service" BOOLEAN NOT NULL DEFAULT false,
    "parent_product_code" VARCHAR(50),
    "pack_quantity" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "default_discount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "default_supplier_id" UUID,
    "order_qty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "order_date" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_price_locked" BOOLEAN NOT NULL DEFAULT false,
    "image_url" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_prices" (
    "id" SERIAL NOT NULL,
    "product_id" UUID NOT NULL,
    "price_level" SMALLINT NOT NULL,
    "sell_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "min_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,

    CONSTRAINT "product_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_aliases" (
    "id" SERIAL NOT NULL,
    "product_id" UUID NOT NULL,
    "alias_code" VARCHAR(100) NOT NULL,

    CONSTRAINT "product_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(500) NOT NULL,
    "address" TEXT,
    "phone" VARCHAR(50),
    "category" VARCHAR(100),
    "price_type" SMALLINT NOT NULL DEFAULT 1,
    "total_purchases" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "outstanding_ar" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "points" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "deposit_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "credit_limit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "credit_term_days" INTEGER NOT NULL DEFAULT 0,
    "exclude_points" BOOLEAN NOT NULL DEFAULT false,
    "branch" VARCHAR(100),
    "is_branch" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "default_discount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "join_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(500) NOT NULL,
    "address" TEXT,
    "phone" VARCHAR(50),
    "contact_person" VARCHAR(200),
    "notes" TEXT,
    "bank_account" VARCHAR(100),
    "credit_term_days" INTEGER NOT NULL DEFAULT 0,
    "total_purchases" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "outstanding_ap" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salesman" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salesman_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_headers" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(50) NOT NULL,
    "purchase_date" DATE NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_type" "PurchaseType" NOT NULL,
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "down_payment" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "operator" VARCHAR(100) NOT NULL,
    "settlement" "SettlementStatus" NOT NULL DEFAULT 'lunas',
    "is_validated" BOOLEAN NOT NULL DEFAULT false,
    "is_extended_valid" BOOLEAN NOT NULL DEFAULT false,
    "tax_invoice_no" VARCHAR(100),
    "due_date" DATE,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_headers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_details" (
    "id" UUID NOT NULL,
    "purchase_header_id" UUID,
    "product_id" UUID NOT NULL,
    "purchase_price" DECIMAL(18,2) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "remaining" DECIMAL(18,4) NOT NULL,
    "discount_1" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "discount_2" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "discount_3" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "discount_4" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "tax_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "origin_tax_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "purchase_date" DATE NOT NULL,
    "purchase_time" TIME NOT NULL,
    "origin" VARCHAR(100),
    "is_validated" BOOLEAN NOT NULL DEFAULT false,
    "return_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_headers" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(50) NOT NULL,
    "sale_date" DATE NOT NULL,
    "sale_time" TIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payment_type" "PaymentType" NOT NULL,
    "customer_id" UUID,
    "salesman_id" UUID,
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "down_payment" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "settlement" "SettlementStatus" NOT NULL DEFAULT 'lunas',
    "due_date" DATE,
    "operator" VARCHAR(100) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "commission" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "operator_commission" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "card_number" VARCHAR(100),
    "points_earned" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total_paid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "is_validated" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_headers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_details" (
    "id" UUID NOT NULL,
    "sale_header_id" UUID NOT NULL,
    "purchase_detail_id" UUID,
    "product_id" UUID NOT NULL,
    "cost_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "sell_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(18,4) NOT NULL,
    "discount_pct" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "tax_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "commission" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "is_promo" BOOLEAN NOT NULL DEFAULT false,
    "promotion_id" UUID,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "return_qty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sale_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_returns" (
    "id" UUID NOT NULL,
    "return_number" VARCHAR(50) NOT NULL,
    "sale_header_id" UUID,
    "return_date" DATE NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "sell_price" DECIMAL(18,2) NOT NULL,
    "cost_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "return_value" DECIMAL(18,2) NOT NULL,
    "purchase_detail_id" UUID,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_returns" (
    "id" UUID NOT NULL,
    "return_number" VARCHAR(50) NOT NULL,
    "purchase_header_id" UUID,
    "return_date" DATE NOT NULL,
    "product_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "purchase_price" DECIMAL(18,2) NOT NULL,
    "return_value" DECIMAL(18,2) NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receivable_payments" (
    "id" UUID NOT NULL,
    "receipt_number" VARCHAR(50) NOT NULL,
    "sale_header_id" UUID NOT NULL,
    "payment_date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "payment_method" VARCHAR(50),
    "operator" VARCHAR(100) NOT NULL,
    "from_deposit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receivable_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receivable_giros" (
    "id" UUID NOT NULL,
    "giro_number" VARCHAR(100) NOT NULL,
    "customer_id" UUID NOT NULL,
    "recipient" VARCHAR(200),
    "amount" DECIMAL(18,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "GiroStatus" NOT NULL DEFAULT 'belum_cair',
    "received_date" DATE,
    "sale_header_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receivable_giros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payable_payments" (
    "id" UUID NOT NULL,
    "receipt_number" VARCHAR(50) NOT NULL,
    "purchase_header_id" UUID NOT NULL,
    "payment_date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "payment_method" VARCHAR(50),
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payable_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payable_giros" (
    "id" UUID NOT NULL,
    "giro_number" VARCHAR(100) NOT NULL,
    "supplier_id" UUID NOT NULL,
    "payer" VARCHAR(200),
    "amount" DECIMAL(18,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "GiroStatus" NOT NULL DEFAULT 'belum_cair',
    "received_date" DATE,
    "purchase_header_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payable_giros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_transactions" (
    "id" UUID NOT NULL,
    "transaction_code" VARCHAR(50),
    "transaction_date" DATE NOT NULL,
    "direction" "CashDirection" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "description" TEXT,
    "operator" VARCHAR(100) NOT NULL,
    "reference_type" VARCHAR(50),
    "reference_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operational_expenses" (
    "id" UUID NOT NULL,
    "expense_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "category" VARCHAR(100),
    "operator" VARCHAR(100) NOT NULL,
    "has_kas_entry" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operational_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_adjustments" (
    "id" UUID NOT NULL,
    "reference_no" VARCHAR(50) NOT NULL,
    "adjustment_date" DATE NOT NULL,
    "product_id" UUID NOT NULL,
    "stock_before" DECIMAL(18,4) NOT NULL,
    "stock_after" DECIMAL(18,4) NOT NULL,
    "difference" DECIMAL(18,4) NOT NULL,
    "qty_out" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "reason" TEXT,
    "operator" VARCHAR(100) NOT NULL,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfer_headers" (
    "id" UUID NOT NULL,
    "transfer_number" VARCHAR(50) NOT NULL,
    "transfer_date" DATE NOT NULL,
    "transfer_time" TIME,
    "destination" VARCHAR(200),
    "total_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfer_headers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfer_details" (
    "id" UUID NOT NULL,
    "transfer_header_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "purchase_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "sell_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "source_purchase_invoice" VARCHAR(50),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfer_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cashier_deposits" (
    "id" UUID NOT NULL,
    "reference_no" VARCHAR(50) NOT NULL,
    "deposit_date" DATE NOT NULL,
    "deposit_time" TIME,
    "amount" DECIMAL(18,2) NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "cashier_name" VARCHAR(200),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cashier_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_deposits" (
    "id" UUID NOT NULL,
    "receipt_number" VARCHAR(50) NOT NULL,
    "deposit_date" DATE NOT NULL,
    "deposit_time" TIME,
    "customer_id" UUID NOT NULL,
    "credit_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "debit_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "source" VARCHAR(200),
    "operator" VARCHAR(100) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_payments" (
    "id" UUID NOT NULL,
    "reference_no" VARCHAR(30),
    "payment_date" DATE NOT NULL,
    "salesman_id" UUID NOT NULL,
    "sale_header_id" UUID,
    "amount" DECIMAL(18,2) NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "point_balances" (
    "id" SERIAL NOT NULL,
    "customer_id" UUID NOT NULL,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "point_redemptions" (
    "id" UUID NOT NULL,
    "reference_no" VARCHAR(50) NOT NULL,
    "customer_id" UUID NOT NULL,
    "redemption_date" DATE NOT NULL,
    "redemption_time" TIME,
    "points_redeemed" DECIMAL(18,2) NOT NULL,
    "balance_before" INTEGER NOT NULL DEFAULT 0,
    "balance_after" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "operator" VARCHAR(100) NOT NULL,
    "is_cancelled" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_by" VARCHAR(100),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" UUID NOT NULL,
    "product_id" UUID,
    "category_id" INTEGER,
    "promo_type" VARCHAR(30) NOT NULL DEFAULT 'percentage_discount',
    "discount_pct" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "fixed_price" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "buy_qty" INTEGER NOT NULL DEFAULT 0,
    "get_qty" INTEGER NOT NULL DEFAULT 0,
    "point_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "user_id" UUID,
    "action" VARCHAR(50) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" VARCHAR(100),
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_cancellations" (
    "id" UUID NOT NULL,
    "cancellation_no" VARCHAR(50) NOT NULL,
    "sale_header_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "cancelled_items" JSONB,
    "cancelled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_cancellations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_audit_logs" (
    "id" UUID NOT NULL,
    "sale_header_id" UUID NOT NULL,
    "change_date" DATE NOT NULL,
    "change_time" TIME,
    "change_type" VARCHAR(50) NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" SERIAL NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value" TEXT,
    "value_type" VARCHAR(20) NOT NULL DEFAULT 'string',
    "category" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "address" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distribution_headers" (
    "id" UUID NOT NULL,
    "dist_number" VARCHAR(50) NOT NULL,
    "dist_date" DATE NOT NULL,
    "from_store_id" UUID NOT NULL,
    "to_store_id" UUID NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "distribution_headers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distribution_details" (
    "id" UUID NOT NULL,
    "dist_header_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "distribution_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_opname_records" (
    "id" UUID NOT NULL,
    "opname_date" DATE NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "system_stock" DECIMAL(18,4) NOT NULL,
    "actual_stock" DECIMAL(18,4) NOT NULL,
    "difference" DECIMAL(18,4) NOT NULL,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_opname_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "shipment_date" DATE NOT NULL,
    "shipment_no" VARCHAR(50) NOT NULL,
    "invoice_number" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfer_types" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" VARCHAR(200) NOT NULL,

    CONSTRAINT "transfer_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "order_number" VARCHAR(50) NOT NULL,
    "order_date" DATE NOT NULL,
    "supplier_id" UUID NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    "operator" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_details" (
    "id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "received_qty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "purchase_order_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_configs" (
    "id" SERIAL NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value" TEXT,
    "category" VARCHAR(50) NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_uid_key" ON "users"("uid");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_role_resource_action_key" ON "permissions"("role", "resource", "action");

-- CreateIndex
CREATE UNIQUE INDEX "user_permission_overrides_user_id_resource_action_key" ON "user_permission_overrides"("user_id", "resource", "action");

-- CreateIndex
CREATE UNIQUE INDEX "categories_code_key" ON "categories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "products_code_key" ON "products"("code");

-- CreateIndex
CREATE INDEX "products_barcode_idx" ON "products"("barcode");

-- CreateIndex
CREATE INDEX "products_name_idx" ON "products"("name");

-- CreateIndex
CREATE UNIQUE INDEX "product_prices_product_id_price_level_key" ON "product_prices"("product_id", "price_level");

-- CreateIndex
CREATE UNIQUE INDEX "product_aliases_alias_code_key" ON "product_aliases"("alias_code");

-- CreateIndex
CREATE UNIQUE INDEX "customers_code_key" ON "customers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_code_key" ON "suppliers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "salesman_code_key" ON "salesman"("code");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_headers_invoice_number_key" ON "purchase_headers"("invoice_number");

-- CreateIndex
CREATE INDEX "purchase_headers_purchase_date_idx" ON "purchase_headers"("purchase_date");

-- CreateIndex
CREATE INDEX "purchase_details_product_id_purchase_date_purchase_time_idx" ON "purchase_details"("product_id", "purchase_date", "purchase_time");

-- CreateIndex
CREATE UNIQUE INDEX "sale_headers_invoice_number_key" ON "sale_headers"("invoice_number");

-- CreateIndex
CREATE INDEX "sale_headers_sale_date_idx" ON "sale_headers"("sale_date");

-- CreateIndex
CREATE INDEX "sale_headers_customer_id_idx" ON "sale_headers"("customer_id");

-- CreateIndex
CREATE INDEX "sale_headers_settlement_idx" ON "sale_headers"("settlement");

-- CreateIndex
CREATE INDEX "sale_details_sale_header_id_idx" ON "sale_details"("sale_header_id");

-- CreateIndex
CREATE INDEX "sale_details_product_id_idx" ON "sale_details"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "receivable_giros_giro_number_key" ON "receivable_giros"("giro_number");

-- CreateIndex
CREATE UNIQUE INDEX "payable_giros_giro_number_key" ON "payable_giros"("giro_number");

-- CreateIndex
CREATE INDEX "cash_transactions_transaction_date_idx" ON "cash_transactions"("transaction_date");

-- CreateIndex
CREATE UNIQUE INDEX "transfer_headers_transfer_number_key" ON "transfer_headers"("transfer_number");

-- CreateIndex
CREATE UNIQUE INDEX "point_balances_customer_id_key" ON "point_balances"("customer_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "settings_key_key" ON "settings"("key");

-- CreateIndex
CREATE INDEX "settings_category_idx" ON "settings"("category");

-- CreateIndex
CREATE UNIQUE INDEX "stores_code_key" ON "stores"("code");

-- CreateIndex
CREATE UNIQUE INDEX "distribution_headers_dist_number_key" ON "distribution_headers"("dist_number");

-- CreateIndex
CREATE UNIQUE INDEX "transfer_types_code_key" ON "transfer_types"("code");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_order_number_key" ON "purchase_orders"("order_number");

-- CreateIndex
CREATE INDEX "purchase_orders_order_date_idx" ON "purchase_orders"("order_date");

-- CreateIndex
CREATE UNIQUE INDEX "print_configs_key_key" ON "print_configs"("key");

-- AddForeignKey
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_aliases" ADD CONSTRAINT "product_aliases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_headers" ADD CONSTRAINT "purchase_headers_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_headers" ADD CONSTRAINT "purchase_headers_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_details" ADD CONSTRAINT "purchase_details_purchase_header_id_fkey" FOREIGN KEY ("purchase_header_id") REFERENCES "purchase_headers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_details" ADD CONSTRAINT "purchase_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_details" ADD CONSTRAINT "purchase_details_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_headers" ADD CONSTRAINT "sale_headers_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_headers" ADD CONSTRAINT "sale_headers_salesman_id_fkey" FOREIGN KEY ("salesman_id") REFERENCES "salesman"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_headers" ADD CONSTRAINT "sale_headers_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_details" ADD CONSTRAINT "sale_details_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_details" ADD CONSTRAINT "sale_details_purchase_detail_id_fkey" FOREIGN KEY ("purchase_detail_id") REFERENCES "purchase_details"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_details" ADD CONSTRAINT "sale_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_details" ADD CONSTRAINT "sale_details_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_details" ADD CONSTRAINT "sale_details_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_purchase_detail_id_fkey" FOREIGN KEY ("purchase_detail_id") REFERENCES "purchase_details"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_purchase_header_id_fkey" FOREIGN KEY ("purchase_header_id") REFERENCES "purchase_headers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receivable_giros" ADD CONSTRAINT "receivable_giros_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receivable_giros" ADD CONSTRAINT "receivable_giros_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payable_payments" ADD CONSTRAINT "payable_payments_purchase_header_id_fkey" FOREIGN KEY ("purchase_header_id") REFERENCES "purchase_headers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payable_giros" ADD CONSTRAINT "payable_giros_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payable_giros" ADD CONSTRAINT "payable_giros_purchase_header_id_fkey" FOREIGN KEY ("purchase_header_id") REFERENCES "purchase_headers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfer_details" ADD CONSTRAINT "transfer_details_transfer_header_id_fkey" FOREIGN KEY ("transfer_header_id") REFERENCES "transfer_headers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfer_details" ADD CONSTRAINT "transfer_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_deposits" ADD CONSTRAINT "customer_deposits_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payments" ADD CONSTRAINT "commission_payments_salesman_id_fkey" FOREIGN KEY ("salesman_id") REFERENCES "salesman"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payments" ADD CONSTRAINT "commission_payments_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_balances" ADD CONSTRAINT "point_balances_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_redemptions" ADD CONSTRAINT "point_redemptions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_cancellations" ADD CONSTRAINT "invoice_cancellations_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_audit_logs" ADD CONSTRAINT "sale_audit_logs_sale_header_id_fkey" FOREIGN KEY ("sale_header_id") REFERENCES "sale_headers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distribution_headers" ADD CONSTRAINT "distribution_headers_from_store_id_fkey" FOREIGN KEY ("from_store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distribution_headers" ADD CONSTRAINT "distribution_headers_to_store_id_fkey" FOREIGN KEY ("to_store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distribution_details" ADD CONSTRAINT "distribution_details_dist_header_id_fkey" FOREIGN KEY ("dist_header_id") REFERENCES "distribution_headers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distribution_details" ADD CONSTRAINT "distribution_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opname_records" ADD CONSTRAINT "stock_opname_records_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opname_records" ADD CONSTRAINT "stock_opname_records_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_details" ADD CONSTRAINT "purchase_order_details_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_details" ADD CONSTRAINT "purchase_order_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
