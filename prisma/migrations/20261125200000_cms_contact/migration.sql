CREATE TABLE "CmsContact" (
    "id" TEXT NOT NULL,
    "supportEmail" TEXT,
    "partnerEmail" TEXT,
    "phone" TEXT,
    "linkedin" TEXT,
    "facebook" TEXT,
    "instagram" TEXT,
    "tiktok" TEXT,
    "twitter" TEXT,
    "youtube" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CmsContact_pkey" PRIMARY KEY ("id")
);
