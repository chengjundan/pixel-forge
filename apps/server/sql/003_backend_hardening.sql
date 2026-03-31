CREATE INDEX IF NOT EXISTS idx_artworks_source_image_active
ON artworks(source_image)
WHERE deleted_at IS NULL AND source_image IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_generation_tasks_input_image_active
ON generation_tasks(input_image)
WHERE status IN ('queued', 'processing', 'done');
