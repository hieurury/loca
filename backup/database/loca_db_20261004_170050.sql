--
-- PostgreSQL database dump
--

-- Dumped from database version 16.4
-- Dumped by pg_dump version 16.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: loca_user
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO loca_user;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: loca_user
--

COMMENT ON SCHEMA public IS '';


--
-- Name: tiger; Type: SCHEMA; Schema: -; Owner: loca_user
--

CREATE SCHEMA tiger;


ALTER SCHEMA tiger OWNER TO loca_user;

--
-- Name: tiger_data; Type: SCHEMA; Schema: -; Owner: loca_user
--

CREATE SCHEMA tiger_data;


ALTER SCHEMA tiger_data OWNER TO loca_user;

--
-- Name: topology; Type: SCHEMA; Schema: -; Owner: loca_user
--

CREATE SCHEMA topology;


ALTER SCHEMA topology OWNER TO loca_user;

--
-- Name: SCHEMA topology; Type: COMMENT; Schema: -; Owner: loca_user
--

COMMENT ON SCHEMA topology IS 'PostGIS Topology schema';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: approval_status; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.approval_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'SUSPENDED'
);


ALTER TYPE public.approval_status OWNER TO loca_user;

--
-- Name: location_type; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.location_type AS ENUM (
    'FIXED',
    'MOBILE'
);


ALTER TYPE public.location_type OWNER TO loca_user;

--
-- Name: operating_status; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.operating_status AS ENUM (
    'AVAILABLE',
    'BUSY',
    'PAUSED',
    'OFFLINE'
);


ALTER TYPE public.operating_status OWNER TO loca_user;

--
-- Name: revision_status; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.revision_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);


ALTER TYPE public.revision_status OWNER TO loca_user;

--
-- Name: user_role; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.user_role AS ENUM (
    'USER',
    'ADMIN'
);


ALTER TYPE public.user_role OWNER TO loca_user;

--
-- Name: user_status; Type: TYPE; Schema: public; Owner: loca_user
--

CREATE TYPE public.user_status AS ENUM (
    'ACTIVE',
    'PENDING_VERIFICATION',
    'LOCKED',
    'DEACTIVATED'
);


ALTER TYPE public.user_status OWNER TO loca_user;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_audit_logs; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.admin_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    admin_id uuid NOT NULL,
    action character varying(100) NOT NULL,
    target_type character varying(100) NOT NULL,
    target_id uuid,
    metadata jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.admin_audit_logs OWNER TO loca_user;

--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.refresh_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked boolean DEFAULT false NOT NULL,
    revoked_at timestamp with time zone,
    ip_address character varying(45),
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.refresh_tokens OWNER TO loca_user;

--
-- Name: service_categories; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.service_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(100) NOT NULL,
    icon_url text,
    sort_order smallint DEFAULT 99 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.service_categories OWNER TO loca_user;

--
-- Name: service_revisions; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.service_revisions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_id uuid NOT NULL,
    submitted_by uuid NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    category_id uuid NOT NULL,
    avatar_url text,
    cover_image_url text,
    phone character varying(20),
    website character varying(255),
    address text,
    location public.geography(Point,4326),
    location_type public.location_type,
    service_type_slug character varying(64),
    service_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    status public.revision_status DEFAULT 'PENDING'::public.revision_status NOT NULL,
    rejection_reason text,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.service_revisions OWNER TO loca_user;

--
-- Name: services; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.services (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid NOT NULL,
    category_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    avatar_url text,
    cover_image_url text,
    phone character varying(20),
    website character varying(255),
    address text,
    location public.geography(Point,4326),
    location_type public.location_type,
    service_type_slug character varying(64),
    service_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    location_sharing_enabled boolean DEFAULT false NOT NULL,
    location_updated_at timestamp with time zone,
    location_accuracy_m numeric(10,2),
    status public.operating_status DEFAULT 'OFFLINE'::public.operating_status NOT NULL,
    paused_until timestamp with time zone,
    approval_status public.approval_status DEFAULT 'PENDING'::public.approval_status NOT NULL,
    rejection_reason text,
    approved_by uuid,
    approved_at timestamp with time zone,
    suspension_reason text,
    suspended_until timestamp with time zone,
    suspended_at timestamp with time zone,
    suspended_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);


ALTER TABLE public.services OWNER TO loca_user;

--
-- Name: users; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email character varying(255),
    phone character varying(20),
    password_hash character varying(255) NOT NULL,
    full_name character varying(255) NOT NULL,
    avatar_url text,
    role public.user_role DEFAULT 'USER'::public.user_role NOT NULL,
    status public.user_status DEFAULT 'PENDING_VERIFICATION'::public.user_status NOT NULL,
    email_verified_at timestamp with time zone,
    phone_verified_at timestamp with time zone,
    failed_login_count smallint DEFAULT 0 NOT NULL,
    locked_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT users_email_or_phone_required CHECK (((email IS NOT NULL) OR (phone IS NOT NULL)))
);


ALTER TABLE public.users OWNER TO loca_user;

--
-- Name: verification_tokens; Type: TABLE; Schema: public; Owner: loca_user
--

CREATE TABLE public.verification_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token text NOT NULL,
    type character varying(50) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.verification_tokens OWNER TO loca_user;

--
-- Data for Name: admin_audit_logs; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.admin_audit_logs (id, admin_id, action, target_type, target_id, metadata, created_at) FROM stdin;
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.refresh_tokens (id, user_id, token, expires_at, revoked, revoked_at, ip_address, user_agent, created_at) FROM stdin;
\.


--
-- Data for Name: service_categories; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.service_categories (id, name, slug, icon_url, sort_order, is_active, created_at, updated_at) FROM stdin;
9e1bd0f1-e51e-46db-b30d-df0463c441b8	Di chuyển & Vận tải	di-chuyen	Car	1	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
f11ffb66-9fce-4027-a77c-d372481b767e	Ăn uống	an-uong	Utensils	2	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
9f46b78f-1483-4c59-a854-c1f7deb50d6b	Thực phẩm & Nông sản	thuc-pham	ShoppingBag	3	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
b49c0ed4-95f2-4864-833c-f17dbdb0d92f	Tạp hóa	tap-hoa	Store	4	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
cb25a3b4-86d7-4220-bfbe-2d648568e066	Sửa chữa & Kỹ thuật	sua-chua	Wrench	5	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
7c572891-d975-4256-905e-b9e3c67ca5fa	Làm đẹp & Chăm sóc	lam-dep	Sparkles	6	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
788bbd17-16b2-4bf2-ab25-32ba640c0982	Du lịch & Lưu trú	du-lich	Plane	7	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
712d3a43-fdbb-4f0a-ac97-0095422de034	Vui chơi & Giải trí	vui-choi-giai-tri	Gamepad2	8	t	2026-10-02 11:40:27.852256+00	2026-10-02 11:40:27.852256+00
\.


--
-- Data for Name: service_revisions; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.service_revisions (id, service_id, submitted_by, name, description, category_id, avatar_url, cover_image_url, phone, website, address, location, location_type, service_type_slug, service_config, status, rejection_reason, reviewed_by, reviewed_at, created_at) FROM stdin;
\.


--
-- Data for Name: services; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.services (id, provider_id, category_id, name, description, avatar_url, cover_image_url, phone, website, address, location, location_type, service_type_slug, service_config, location_sharing_enabled, location_updated_at, location_accuracy_m, status, paused_until, approval_status, rejection_reason, approved_by, approved_at, suspension_reason, suspended_until, suspended_at, suspended_by, created_at, updated_at, deleted_at) FROM stdin;
33333333-3333-4333-8333-333333333333	22222222-2222-4222-8222-222222222222	f11ffb66-9fce-4027-a77c-d372481b767e	Cà Phê Muối Chú Long	Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, có wifi tốc độ cao, nhận giao hàng tận nơi trong bán kính 3km.	https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80	https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80	0918888777	https://facebook.com/caphemuoichulong	3/2 Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ	0101000020E61000007B832F4CA6705A4055185B0872102440	FIXED	quan-ca-phe-tra-sua	{"delivery": true, "order_food": true}	f	\N	\N	AVAILABLE	\N	APPROVED	\N	00000000-0000-4000-8000-000000000001	2026-10-02 11:40:27.905512+00	\N	\N	\N	\N	2026-10-02 11:40:27.905512+00	2026-10-02 11:40:27.905512+00	\N
\.


--
-- Data for Name: spatial_ref_sys; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.spatial_ref_sys (srid, auth_name, auth_srid, srtext, proj4text) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.users (id, email, phone, password_hash, full_name, avatar_url, role, status, email_verified_at, phone_verified_at, failed_login_count, locked_until, created_at, updated_at, deleted_at) FROM stdin;
11111111-1111-4111-8111-111111111111	user@loca.vn	0901234567	$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2	Nguyễn Văn An	https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80	USER	ACTIVE	2026-10-02 11:40:27.900821+00	2026-10-02 11:40:27.900821+00	0	\N	2026-10-02 11:40:27.900821+00	2026-10-02 11:40:27.900821+00	\N
22222222-2222-4222-8222-222222222222	cafe@loca.vn	0918888777	$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2	Trần Thị Mai	https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80	USER	ACTIVE	2026-10-02 11:40:27.902917+00	2026-10-02 11:40:27.902917+00	0	\N	2026-10-02 11:40:27.902917+00	2026-10-02 11:40:27.902917+00	\N
00000000-0000-4000-8000-000000000001	admin@loca.vn	0909999888	$2b$10$cqlA5P74GBHGc.GawG1mDOcBKaDWyiwVrWDK541yoGVJXHgs5Y1gy	Quản trị viên LOCA	https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80	ADMIN	ACTIVE	2026-10-02 11:40:27.903536+00	2026-10-02 11:40:27.903536+00	0	\N	2026-10-02 11:40:27.903536+00	2026-10-02 11:40:27.903536+00	\N
\.


--
-- Data for Name: verification_tokens; Type: TABLE DATA; Schema: public; Owner: loca_user
--

COPY public.verification_tokens (id, user_id, token, type, expires_at, used_at, created_at) FROM stdin;
\.


--
-- Name: admin_audit_logs admin_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_token_key; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_token_key UNIQUE (token);


--
-- Name: service_categories service_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_categories
    ADD CONSTRAINT service_categories_pkey PRIMARY KEY (id);


--
-- Name: service_categories service_categories_slug_key; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_categories
    ADD CONSTRAINT service_categories_slug_key UNIQUE (slug);


--
-- Name: service_revisions service_revisions_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_revisions
    ADD CONSTRAINT service_revisions_pkey PRIMARY KEY (id);


--
-- Name: services services_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: verification_tokens verification_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT verification_tokens_pkey PRIMARY KEY (id);


--
-- Name: verification_tokens verification_tokens_token_key; Type: CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT verification_tokens_token_key UNIQUE (token);


--
-- Name: idx_audit_logs_action; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_audit_logs_action ON public.admin_audit_logs USING btree (action);


--
-- Name: idx_audit_logs_admin_id; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_audit_logs_admin_id ON public.admin_audit_logs USING btree (admin_id);


--
-- Name: idx_audit_logs_created_at; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_audit_logs_created_at ON public.admin_audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_logs_target; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_audit_logs_target ON public.admin_audit_logs USING btree (target_type, target_id);


--
-- Name: idx_refresh_tokens_expires; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_refresh_tokens_expires ON public.refresh_tokens USING btree (expires_at) WHERE (revoked = false);


--
-- Name: idx_refresh_tokens_token; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_refresh_tokens_token ON public.refresh_tokens USING btree (token);


--
-- Name: idx_refresh_tokens_user_id; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_refresh_tokens_user_id ON public.refresh_tokens USING btree (user_id);


--
-- Name: idx_service_categories_slug; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE UNIQUE INDEX idx_service_categories_slug ON public.service_categories USING btree (slug);


--
-- Name: idx_service_categories_sort; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_service_categories_sort ON public.service_categories USING btree (sort_order) WHERE (is_active = true);


--
-- Name: idx_service_revisions_one_pending; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE UNIQUE INDEX idx_service_revisions_one_pending ON public.service_revisions USING btree (service_id) WHERE (status = 'PENDING'::public.revision_status);


--
-- Name: idx_service_revisions_service; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_service_revisions_service ON public.service_revisions USING btree (service_id);


--
-- Name: idx_service_revisions_status; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_service_revisions_status ON public.service_revisions USING btree (status);


--
-- Name: idx_services_approval; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_approval ON public.services USING btree (approval_status) WHERE (deleted_at IS NULL);


--
-- Name: idx_services_category_id; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_category_id ON public.services USING btree (category_id);


--
-- Name: idx_services_location_gist; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_location_gist ON public.services USING gist (location) WHERE ((deleted_at IS NULL) AND (approval_status = 'APPROVED'::public.approval_status));


--
-- Name: idx_services_provider_id; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_provider_id ON public.services USING btree (provider_id);


--
-- Name: idx_services_status; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_status ON public.services USING btree (status) WHERE (deleted_at IS NULL);


--
-- Name: idx_services_type_slug; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_services_type_slug ON public.services USING btree (service_type_slug);


--
-- Name: idx_users_deleted_at; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_users_deleted_at ON public.users USING btree (deleted_at) WHERE (deleted_at IS NULL);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_users_email ON public.users USING btree (email) WHERE (email IS NOT NULL);


--
-- Name: idx_users_phone; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_users_phone ON public.users USING btree (phone) WHERE (phone IS NOT NULL);


--
-- Name: idx_users_role; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_users_role ON public.users USING btree (role);


--
-- Name: idx_verification_tokens_token; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_verification_tokens_token ON public.verification_tokens USING btree (token);


--
-- Name: idx_verification_tokens_user_id; Type: INDEX; Schema: public; Owner: loca_user
--

CREATE INDEX idx_verification_tokens_user_id ON public.verification_tokens USING btree (user_id);


--
-- Name: admin_audit_logs admin_audit_logs_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: service_revisions service_revisions_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_revisions
    ADD CONSTRAINT service_revisions_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.service_categories(id) ON DELETE RESTRICT;


--
-- Name: service_revisions service_revisions_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_revisions
    ADD CONSTRAINT service_revisions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: service_revisions service_revisions_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_revisions
    ADD CONSTRAINT service_revisions_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE CASCADE;


--
-- Name: service_revisions service_revisions_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.service_revisions
    ADD CONSTRAINT service_revisions_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: services services_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: services services_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.service_categories(id) ON DELETE RESTRICT;


--
-- Name: services services_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: services services_suspended_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.services
    ADD CONSTRAINT services_suspended_by_fkey FOREIGN KEY (suspended_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: verification_tokens verification_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: loca_user
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT verification_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: loca_user
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO PUBLIC;


--
-- PostgreSQL database dump complete
--

