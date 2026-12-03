ALTER TABLE public.freestyles ADD COLUMN cover_url text;
ALTER TABLE public.freestyles ADD CONSTRAINT freestyles_cover_url_image CHECK (cover_url IS NULL OR (length(cover_url) <= 300000 AND left(cover_url, 40) ~ '^data:image/(jpeg|png|webp);base64,'));
COMMENT ON COLUMN public.freestyles.cover_url IS 'Optional per-freestyle cover as a resized image data URL; NULL keeps the default thumbnail.';