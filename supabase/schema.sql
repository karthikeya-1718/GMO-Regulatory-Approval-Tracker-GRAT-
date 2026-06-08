create extension if not exists "pgcrypto";

create type user_role as enum ('company', 'officer', 'admin');
create type authority_name as enum ('RCGM', 'GEAC', 'FSSAI');
create type approval_stage_name as enum ('draft', 'rcgm', 'geac', 'fssai', 'approved');
create type stage_status as enum ('pending', 'approved', 'rejected', 'changes_requested');
create type document_type as enum (
  'trial_report',
  'biosafety_report',
  'risk_assessment',
  'approval_certificate',
  'environmental_assessment',
  'toxicology_report'
);

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  registration_number text unique not null,
  contact_email text not null,
  address text not null,
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text,
  role user_role not null default 'company',
  company_id uuid references companies(id) on delete set null,
  authority authority_name,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint officer_authority_required check (
    (role = 'officer' and authority is not null) or (role <> 'officer')
  )
);

create table gmo_products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  product_name text not null,
  crop_type text not null,
  gmo_type text not null,
  description text,
  intended_use text not null,
  current_stage approval_stage_name not null default 'draft',
  overall_status stage_status not null default 'pending',
  compliance_score numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references gmo_products(id) on delete cascade,
  document_type document_type not null,
  file_url text not null,
  version integer not null default 1,
  ocr_extracted_data jsonb not null default '{}'::jsonb,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid references users(id) on delete set null
);

create table approval_stages (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references gmo_products(id) on delete cascade,
  stage approval_stage_name not null,
  status stage_status not null default 'pending',
  officer_id uuid references users(id) on delete set null,
  remarks text,
  actioned_at timestamptz,
  unique(product_id, stage)
);

create table compliance_rules (
  id uuid primary key default gen_random_uuid(),
  stage approval_stage_name not null,
  required_document_type document_type not null,
  is_mandatory boolean not null default true,
  created_by_admin uuid references users(id) on delete set null,
  unique(stage, required_document_type)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references gmo_products(id) on delete cascade,
  action text not null,
  performed_by uuid references users(id) on delete set null,
  timestamp timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

insert into compliance_rules(stage, required_document_type, is_mandatory) values
  ('rcgm', 'trial_report', true),
  ('rcgm', 'biosafety_report', true),
  ('geac', 'trial_report', true),
  ('geac', 'risk_assessment', true),
  ('geac', 'environmental_assessment', true),
  ('geac', 'biosafety_report', true),
  ('fssai', 'approval_certificate', true),
  ('fssai', 'toxicology_report', true),
  ('fssai', 'risk_assessment', true);
