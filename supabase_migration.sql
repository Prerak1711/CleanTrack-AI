-- ====================================================================
-- CleanTrack AI - Production Database Migration & Security RLS
-- ====================================================================
-- Instructions:
-- 1. Open Supabase Dashboard: https://supabase.com/dashboard/project/jpbfovficuwdrwyuhmrj
-- 2. Go to: SQL Editor -> Click "+ New Query"
-- 3. Paste the entire SQL script below and click "RUN"
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. CONVERT 'id' COLUMN FROM UUID TO TEXT (PRESERVES EXISTING DATA)
-- --------------------------------------------------------------------
ALTER TABLE public.reports
ALTER COLUMN id DROP DEFAULT;

ALTER TABLE public.reports
ALTER COLUMN id TYPE TEXT
USING id::text;

-- --------------------------------------------------------------------
-- 2. ENSURE ALL REQUIRED COLUMNS EXIST ON 'public.reports'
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
-- 3. ENSURE 'detections' COLUMN TYPE IS JSONB
-- --------------------------------------------------------------------
ALTER TABLE public.reports
ALTER COLUMN detections TYPE JSONB
USING detections::jsonb;

ALTER TABLE public.reports
ALTER COLUMN detections SET DEFAULT '[]'::jsonb;

-- --------------------------------------------------------------------
-- 4. DRIVER PRESENCE & LIVE GPS TRACKING TABLE
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.driver_locations (
    driver_id TEXT PRIMARY KEY,
    driver_name TEXT DEFAULT 'Driver',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    accuracy DOUBLE PRECISION,
    heading DOUBLE PRECISION,
    speed DOUBLE PRECISION,
    last_seen TIMESTAMPTZ DEFAULT NOW(),
    is_online BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.driver_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon select on driver_locations" ON public.driver_locations;
DROP POLICY IF EXISTS "Allow anon insert on driver_locations" ON public.driver_locations;
DROP POLICY IF EXISTS "Allow anon update on driver_locations" ON public.driver_locations;

-- --------------------------------------------------------------------
-- 5. STRICT ROW LEVEL SECURITY (RLS) ON 'reports' TABLE
-- --------------------------------------------------------------------
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Remove all permissive policies that gave unrestricted access to anonymous clients
DROP POLICY IF EXISTS "Allow anon select on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow anon insert on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow anon update on reports" ON public.reports;
DROP POLICY IF EXISTS "Allow dashboard read access on reports" ON public.reports;
DROP POLICY IF EXISTS "Public reports access" ON public.reports;

-- Note: All backend operations use SUPABASE_SERVICE_ROLE_KEY which automatically
-- bypasses RLS and has full read/write authority server-side.

-- --------------------------------------------------------------------
-- 6. STRICT RLS POLICIES FOR PRIVATE BUCKET 'waste-images'
-- --------------------------------------------------------------------
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon insert into waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon select from waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon update in waste-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow view waste images" ON storage.objects;

-- --------------------------------------------------------------------
-- 7. REFRESH POSTGREST SCHEMA CACHE
-- --------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
