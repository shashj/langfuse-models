-- AlterTable
ALTER TABLE "registry_models" ADD COLUMN     "details" JSONB,
ADD COLUMN     "kinds" TEXT[] DEFAULT ARRAY['chat']::TEXT[];
