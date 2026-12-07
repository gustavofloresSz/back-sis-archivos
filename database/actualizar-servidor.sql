-- Probar primero sobre una copia del respaldo y ejecutar con la aplicación detenida.
-- No modifica registros de trámites, rutas ni PDF.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '2min';
ALTER TABLE public.tramite ADD COLUMN IF NOT EXISTS ci text NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'tipo_documento' AND n.nspname = 'public') THEN
    CREATE TYPE public.tipo_documento AS ENUM ('plano', 'resolucion', 'otro');
  END IF;
END $$;
ALTER TABLE public.archivo ADD COLUMN IF NOT EXISTS tipo_documento public.tipo_documento NULL;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'archivo' AND column_name = 'tipos_sello') THEN
    -- Solo se convierte una clasificación inequívoca. Los valores nulos y las
    -- antiguas copias con ambos sellos quedan sin identificar; se conservan sus PDF.
    UPDATE public.archivo SET tipo_documento = (tipos_sello[1]::text)::public.tipo_documento
      WHERE tipo_documento IS NULL AND cardinality(tipos_sello) = 1;
    ALTER TABLE public.archivo DROP COLUMN tipos_sello;
  END IF;
END $$;
DROP TYPE IF EXISTS public.tipo_sello;
COMMIT;

SELECT 'Actualización completada' AS resultado;
SELECT table_name AS tabla, column_name AS campo, udt_name AS tipo
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'tramite' AND column_name = 'ci')
    OR (table_name = 'archivo' AND column_name IN ('tipo_documento', 'tipos_sello')))
ORDER BY table_name, column_name;
SELECT (SELECT count(*) FROM public.tramite) AS tramites,
       (SELECT count(*) FROM public.archivo) AS archivos;
