-- ====================================================================
-- CleanTrack AI - Production Security RLS Migration
-- ====================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard/project/jpbfovficuwdrwyuhmrj
-- 2. Go to: SQL Editor -> Click "+ New Query"
-- 3. Paste the entire SQL script below and click "RUN"
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. ENSURE ALL REQUIRED COLUMNS EXIST ON THE 'reports' TABLE
-- --------------------------------------------------------------------
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Unknown';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION DEFAULT 0;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS object_count INTEGER DEFAULT 0;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS detections JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS severity TEXT DEFAULT 'Low';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS severity_reason TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS user_id TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS reporter_name TEXT DEFAULT 'Citizen User';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS assigned_driver_id TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'reported';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS clean_points INTEGER DEFAULT 0;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS points_awarded BOOLEAN DEFAULT FALSE;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS image_name TEXT DEFAULT 'waste_photo.jpg';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS accuracy DOUBLE PRECISION;


-- --------------------------------------------------------------------
-- 2. STRICT ROW LEVEL SECURITY (RLS) ON 'reports' TABLE
-- --------------------------------------------------------------------
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Remove all permissive policies that gave unrestricted access to anonymous clients
DROP POLICY IF EXISTS "Allow anon select on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow anon insert on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow anon update on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow dashboard read access on reports" ON public.reports;
DROP POLICY IF EXISTS "Public reports access" ON public.reports;

-- All direct anonymous REST operations (inserts, updates, reads) from browsers are BLOCKED by RLS.
-- All authoritative database operations are securely proxied via Render FastAPI backend
-- using server-side service credentials (SUPABASE_SERVICE_ROLE_KEY).


-- --------------------------------------------------------------------
-- 3. STRICT RLS POLICIES FOR PRIVATE BUCKET 'waste-images'
-- --------------------------------------------------------------------
-- Keep bucket 'waste-images' PRIVATE. Block unauthenticated client mutations.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon insert into waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon select from waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon update in waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow view waste images" ON storage.objects;

-- Direct client storage uploads are blocked.
-- Photo uploads and signed URL generation are securely performed by Render FastAPI backend.


-- --------------------------------------------------------------------
-- 4. REFRESH POSTGREST SCHEMA CACHE
-- --------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
