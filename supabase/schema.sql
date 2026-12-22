-- ClassRescue: AI-Powered Intelligent Timetable Recovery System
-- PostgreSQL / Supabase Schema with Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles (Coordinators & Admins)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'coordinator' CHECK (role IN ('coordinator', 'admin', 'viewer')),
  department TEXT DEFAULT 'Computer Engineering',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Faculty
CREATE TABLE IF NOT EXISTS faculty (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  short_code TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Computer Engineering',
  free_slots TEXT[] NOT NULL DEFAULT '{}', -- e.g. {'10-11', '11-12'}
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Classes
CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL, -- e.g. SY-A, SY-B
  semester INTEGER NOT NULL DEFAULT 3,
  student_count INTEGER NOT NULL DEFAULT 60,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Subjects
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  requires_lab BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Rooms (Classrooms & Laboratories)
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL, -- e.g. 301, 302, 303, Lab 1, Lab 2
  room_type TEXT NOT NULL CHECK (room_type IN ('classroom', 'lab')),
  capacity INTEGER NOT NULL DEFAULT 60,
  free_slots TEXT[] NOT NULL DEFAULT '{}',
  is_operational BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Faculty-Subject Eligibility
CREATE TABLE IF NOT EXISTS faculty_subject_eligibility (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  faculty_id UUID NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (faculty_id, subject_id)
);

-- 7. Timetables (Active Schedule Header)
CREATE TABLE IF NOT EXISTS timetables (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  academic_date DATE NOT NULL DEFAULT CURRENT_DATE,
  active_version_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'disrupted', 'conflict')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Timetable Versions (Immutable Snapshots)
CREATE TABLE IF NOT EXISTS timetable_versions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  timetable_id UUID NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  label TEXT NOT NULL,
  snapshot JSONB NOT NULL, -- Full array of TimetableEntry at this version
  created_by TEXT NOT NULL DEFAULT 'coordinator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (timetable_id, version_number)
);

-- 9. Timetable Entries (Current Active Entries)
CREATE TABLE IF NOT EXISTS timetable_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  timetable_id UUID NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL DEFAULT 'Monday',
  time_slot TEXT NOT NULL, -- '10-11', '11-12', '12-1'
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  faculty_id UUID NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  is_modified BOOLEAN NOT NULL DEFAULT FALSE,
  modification_note TEXT,
  version_number INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Disruptions
CREATE TABLE IF NOT EXISTS disruptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  timetable_id UUID NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  raw_input TEXT NOT NULL,
  disruption_type TEXT NOT NULL,
  unavailable_resource TEXT NOT NULL,
  resource_category TEXT NOT NULL CHECK (resource_category IN ('faculty', 'room', 'lab', 'lecture')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  affected_date DATE NOT NULL DEFAULT CURRENT_DATE,
  affected_periods TEXT[] NOT NULL DEFAULT '{}',
  constraints TEXT[] NOT NULL DEFAULT '{}',
  extraction_source TEXT NOT NULL DEFAULT 'gemini',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'proposed', 'approved', 'rejected', 'no_solution')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Affected Lectures
CREATE TABLE IF NOT EXISTS affected_lectures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  disruption_id UUID NOT NULL REFERENCES disruptions(id) ON DELETE CASCADE,
  timetable_entry_id UUID NOT NULL,
  class_name TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  faculty_name TEXT NOT NULL,
  room_name TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Proposed Changes
CREATE TABLE IF NOT EXISTS proposed_changes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  disruption_id UUID NOT NULL REFERENCES disruptions(id) ON DELETE CASCADE,
  base_version_number INTEGER NOT NULL,
  proposed_snapshot JSONB NOT NULL,
  changes_summary JSONB NOT NULL,
  validation_report JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'superseded')),
  modification_instruction TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Approval History
CREATE TABLE IF NOT EXISTS approval_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  disruption_id UUID NOT NULL REFERENCES disruptions(id) ON DELETE CASCADE,
  proposal_id UUID NOT NULL REFERENCES proposed_changes(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'modified')),
  coordinator_note TEXT,
  resulting_version_number INTEGER,
  decided_by TEXT NOT NULL DEFAULT 'Coordinator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Student Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  disruption_id UUID REFERENCES disruptions(id) ON DELETE SET NULL,
  timetable_version_number INTEGER NOT NULL,
  class_name TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp_copy',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_entries_timetable ON timetable_entries(timetable_id);
CREATE INDEX IF NOT EXISTS idx_entries_slot ON timetable_entries(time_slot);
CREATE INDEX IF NOT EXISTS idx_disruptions_status ON disruptions(status);
CREATE INDEX IF NOT EXISTS idx_versions_timetable ON timetable_versions(timetable_id, version_number);
CREATE INDEX IF NOT EXISTS idx_proposals_disruption ON proposed_changes(disruption_id);

-- Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE faculty ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE faculty_subject_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetables ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE disruptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE affected_lectures ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposed_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Coordinator & Authenticated Read/Write Policies (Server routes use service role; authenticated coordinators can read/manage)
CREATE POLICY "Authenticated read access" ON faculty FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read classes" ON classes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read subjects" ON subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read rooms" ON rooms FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read eligibility" ON faculty_subject_eligibility FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read timetables" ON timetables FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read entries" ON timetable_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read disruptions" ON disruptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read versions" ON timetable_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read approvals" ON approval_history FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read notifications" ON notifications FOR SELECT TO authenticated USING (true);

CREATE POLICY "Coordinator write timetables" ON timetables FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write entries" ON timetable_entries FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write disruptions" ON disruptions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write proposals" ON proposed_changes FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write versions" ON timetable_versions FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write approvals" ON approval_history FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Coordinator write notifications" ON notifications FOR ALL TO authenticated USING (true) WITH CHECK (true);
