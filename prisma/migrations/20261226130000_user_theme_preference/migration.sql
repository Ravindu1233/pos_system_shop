CREATE TYPE "ThemePreference" AS ENUM ('light', 'dark');

ALTER TABLE "User"
ADD COLUMN "theme" "ThemePreference" NOT NULL DEFAULT 'light';
