-- A lost password used to be a lost account: there is no email delivery in this stack.
-- A one-time code, issued by the operator and handed over out of band, is the honest
-- replacement. Only the hash is stored.
CREATE TABLE "password_reset_codes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "password_reset_codes_userId_idx" ON "password_reset_codes"("userId");

ALTER TABLE "password_reset_codes" ADD CONSTRAINT "password_reset_codes_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
