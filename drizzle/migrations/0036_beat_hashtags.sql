ALTER TABLE public.beats ADD COLUMN hashtags text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.beats ADD CONSTRAINT beats_hashtags_check CHECK (
  cardinality(hashtags) <= 10
  AND array_position(hashtags, NULL) IS NULL
  AND char_length(array_to_string(hashtags, '')) <= 400
);