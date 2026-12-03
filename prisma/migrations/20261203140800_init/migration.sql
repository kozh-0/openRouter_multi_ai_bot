-- CreateEnum
CREATE TYPE "GenerationMode" AS ENUM ('image', 'video');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('DONATION', 'SUBSCRIPTION', 'GENERATION');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "telegramId" BIGINT NOT NULL,
    "username" VARCHAR(50),
    "first_name" VARCHAR(50),
    "last_name" VARCHAR(50),
    "generation_mode" "GenerationMode" NOT NULL DEFAULT 'image',

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "type" "TransactionType" NOT NULL,
    "payload" TEXT,
    "telegram_charge_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_telegramId_key" ON "User"("telegramId");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_telegram_charge_id_key" ON "Transaction"("telegram_charge_id");

-- CreateIndex
CREATE INDEX "Transaction_user_id_created_at_idx" ON "Transaction"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

