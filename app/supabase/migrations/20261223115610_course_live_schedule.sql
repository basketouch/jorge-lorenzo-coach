-- Apply existing legacy-compatible schedule schema for private Daily course rooms.
-- No sessions or settings are populated automatically.
BEGIN;

CREATE TABLE IF NOT EXISTS public.lecciones_directo (
    leccion_id integer PRIMARY KEY
        REFERENCES public.lecciones_curso(id)
        ON DELETE CASCADE,

    zoom_meeting_id text NOT NULL
        CHECK (zoom_meeting_id ~ '^[0-9]{9,11}$'),

    zoom_passcode text NOT NULL DEFAULT '',

    fecha_inicio timestamptz NOT NULL,

    duracion_minutos integer NOT NULL DEFAULT 120
        CHECK (duracion_minutos > 0),

    acceso_previo_minutos integer NOT NULL DEFAULT 15
        CHECK (acceso_previo_minutos >= 0),

    estado text NOT NULL DEFAULT 'programada'
        CHECK (estado IN (
            'programada',
            'en_directo',
            'finalizada',
            'cancelada'
        )),

    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lecciones_directo
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.lecciones_directo
    FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.lecciones_directo
    TO service_role;

COMMIT;
