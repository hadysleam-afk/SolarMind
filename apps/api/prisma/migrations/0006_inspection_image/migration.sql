-- The inspection photo, kept with the record.
--
-- The API stores uploads on its own disk, and a free Render web service has no persistent
-- disk: every deploy wipes the upload directory, so the photograph behind an old report was
-- simply gone. The report then described a defect it could not show. The bytes are kept here
-- instead, in their own table so no ordinary inspection query has to drag them along.
CREATE TABLE "inspection_images" (
    "inspectionId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inspection_images_pkey" PRIMARY KEY ("inspectionId")
);

ALTER TABLE "inspection_images" ADD CONSTRAINT "inspection_images_inspectionId_fkey"
    FOREIGN KEY ("inspectionId") REFERENCES "inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
