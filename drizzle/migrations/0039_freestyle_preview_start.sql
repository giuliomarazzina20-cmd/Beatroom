ALTER TABLE public.freestyles ADD COLUMN preview_start double precision;
ALTER TABLE public.freestyles ADD CONSTRAINT freestyles_preview_start_range CHECK (preview_start IS NULL OR (preview_start >= 0 AND preview_start < 86400));
COMMENT ON COLUMN public.freestyles.preview_start IS 'Start second of the 10s muted loop shown on the Home Freels card; NULL = cover image or default frame.';