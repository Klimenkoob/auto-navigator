--
-- PostgreSQL database dump
--

\restrict 7ceJTboRozKPkORx6aTSRPgzkbcnIxqx9bbg87WgG0Cb35cz0WjviW7ZaK9NU2p

-- Dumped from database version 16.13
-- Dumped by pg_dump version 16.13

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

ALTER TABLE IF EXISTS ONLY public.synthetic_nodes DROP CONSTRAINT IF EXISTS fk_syn_node_workflow;
ALTER TABLE IF EXISTS ONLY public.synthetic_node_parents DROP CONSTRAINT IF EXISTS fk_snp_parent;
ALTER TABLE IF EXISTS ONLY public.synthetic_node_parents DROP CONSTRAINT IF EXISTS fk_snp_child;
ALTER TABLE IF EXISTS ONLY public.replay_sessions DROP CONSTRAINT IF EXISTS fk_session_synthetic_workflow;
DROP INDEX IF EXISTS public.idx_synthetic_wf_product;
DROP INDEX IF EXISTS public.idx_synthetic_nodes_wf;
DROP INDEX IF EXISTS public.idx_snp_parent;
DROP INDEX IF EXISTS public.idx_snp_child;
ALTER TABLE IF EXISTS ONLY public.synthetic_workflows DROP CONSTRAINT IF EXISTS synthetic_workflows_product_key_key;
ALTER TABLE IF EXISTS ONLY public.synthetic_workflows DROP CONSTRAINT IF EXISTS synthetic_workflows_pkey;
ALTER TABLE IF EXISTS ONLY public.synthetic_nodes DROP CONSTRAINT IF EXISTS synthetic_nodes_pkey;
ALTER TABLE IF EXISTS ONLY public.replay_sessions DROP CONSTRAINT IF EXISTS replay_sessions_pkey;
ALTER TABLE IF EXISTS ONLY public.synthetic_node_parents DROP CONSTRAINT IF EXISTS pk_synthetic_node_parents;
ALTER TABLE IF EXISTS ONLY public.databasechangeloglock DROP CONSTRAINT IF EXISTS databasechangeloglock_pkey;
DROP TABLE IF EXISTS public.synthetic_workflows;
DROP TABLE IF EXISTS public.synthetic_nodes;
DROP TABLE IF EXISTS public.synthetic_node_parents;
DROP TABLE IF EXISTS public.replay_sessions;
DROP TABLE IF EXISTS public.databasechangeloglock;
DROP TABLE IF EXISTS public.databasechangelog;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: databasechangelog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.databasechangelog (
    id character varying(255) NOT NULL,
    author character varying(255) NOT NULL,
    filename character varying(255) NOT NULL,
    dateexecuted timestamp without time zone NOT NULL,
    orderexecuted integer NOT NULL,
    exectype character varying(10) NOT NULL,
    md5sum character varying(35),
    description character varying(255),
    comments character varying(255),
    tag character varying(255),
    liquibase character varying(20),
    contexts character varying(255),
    labels character varying(255),
    deployment_id character varying(10)
);


--
-- Name: databasechangeloglock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.databasechangeloglock (
    id integer NOT NULL,
    locked boolean NOT NULL,
    lockgranted timestamp without time zone,
    lockedby character varying(255)
);


--
-- Name: replay_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.replay_sessions (
    id uuid NOT NULL,
    workflow_id uuid NOT NULL,
    status character varying(50) DEFAULT 'PENDING'::character varying NOT NULL,
    current_node_id uuid,
    variables jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: synthetic_node_parents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.synthetic_node_parents (
    child_node_id uuid NOT NULL,
    parent_node_id uuid NOT NULL
);


--
-- Name: synthetic_nodes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.synthetic_nodes (
    id uuid NOT NULL,
    synthetic_workflow_id uuid NOT NULL,
    action_type character varying(30) NOT NULL,
    url character varying(2048),
    target_text character varying(500),
    container_hint character varying(500),
    css_selector character varying(1000),
    xpath character varying(1000),
    element_tag character varying(30),
    value character varying(2000),
    event_key character varying(50),
    is_variable boolean DEFAULT false,
    variable_name character varying(255),
    is_branch_point boolean DEFAULT false,
    branch_condition character varying(500),
    hit_count integer DEFAULT 1 NOT NULL,
    moderation_status character varying(30) DEFAULT 'PENDING'::character varying NOT NULL,
    semantic_info jsonb,
    select_options jsonb
);


--
-- Name: synthetic_workflows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.synthetic_workflows (
    id uuid NOT NULL,
    product_key character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    sample_count integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);


--
-- Data for Name: databasechangelog; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.databasechangelog (id, author, filename, dateexecuted, orderexecuted, exectype, md5sum, description, comments, tag, liquibase, contexts, labels, deployment_id) FROM stdin;
001-create-workflows-table	auto-navigator	db/changelog/001-create-tables.yaml	2026-04-02 11:10:20.305751	1	EXECUTED	9:2f6d23372659813939e0eeade914a140	createTable tableName=workflows		\N	4.27.0	\N	\N	5117420281
001-create-workflow-steps-table	auto-navigator	db/changelog/001-create-tables.yaml	2026-04-02 11:10:20.316223	2	EXECUTED	9:dfec6f0c74adfbb6564e851d1ab174aa	createTable tableName=workflow_steps		\N	4.27.0	\N	\N	5117420281
001-create-workflow-steps-index	auto-navigator	db/changelog/001-create-tables.yaml	2026-04-02 11:10:20.321778	3	EXECUTED	9:9fdd2ce42f9e5ffb5d235d22148b4a48	createIndex indexName=idx_steps_workflow_order, tableName=workflow_steps		\N	4.27.0	\N	\N	5117420281
001-create-replay-sessions-table	auto-navigator	db/changelog/001-create-tables.yaml	2026-04-02 11:10:20.327994	4	EXECUTED	9:73ef88c30e4f76dfb8ff082f8d895ac5	createTable tableName=replay_sessions		\N	4.27.0	\N	\N	5117420281
002-add-step-status-column	auto-navigator	db/changelog/002-add-step-recovery.yaml	2026-04-02 11:10:20.33227	5	EXECUTED	9:69630de1fb33a9e7ff6363e010e4cabc	addColumn tableName=workflow_steps	Step recovery: mark steps as ORIGINAL/POSSIBLY_INCORRECT/POSSIBLY_CORRECT	\N	4.27.0	\N	\N	5117420281
002-add-parent-step-id	auto-navigator	db/changelog/002-add-step-recovery.yaml	2026-04-02 11:10:20.337459	6	EXECUTED	9:7da2440ec2c152ed85280aa64a6ea327	addColumn tableName=workflow_steps	Link corrected step to the original step it replaces	\N	4.27.0	\N	\N	5117420281
002-index-step-status	auto-navigator	db/changelog/002-add-step-recovery.yaml	2026-04-02 11:10:20.341909	7	EXECUTED	9:49aecc6ac63da3d0c118839fc8c3bfd7	createIndex indexName=idx_steps_workflow_order_status, tableName=workflow_steps		\N	4.27.0	\N	\N	5117420281
004-create-synthetic-workflows	auto-navigator	db/changelog/004-add-synthetic-workflow.yaml	2026-04-02 11:10:20.349503	8	EXECUTED	9:0c24998be11a4a97ae4ed6dd036f4ae7	createTable tableName=synthetic_workflows; createIndex indexName=idx_synthetic_wf_product, tableName=synthetic_workflows		\N	4.27.0	\N	\N	5117420281
004-create-synthetic-nodes	auto-navigator	db/changelog/004-add-synthetic-workflow.yaml	2026-04-02 11:10:20.358813	9	EXECUTED	9:89c971839e25cd73cba8363f9d76e2a6	createTable tableName=synthetic_nodes; createIndex indexName=idx_synthetic_nodes_wf, tableName=synthetic_nodes; createIndex indexName=idx_synthetic_nodes_parent, tableName=synthetic_nodes		\N	4.27.0	\N	\N	5117420281
005-drop-old-tables	auto-navigator	db/changelog/005-migrate-replay-sessions.yaml	2026-04-02 11:10:20.367549	10	EXECUTED	9:a7d61f2e3a7c7097d8f8ff6473b361f1	dropTable tableName=replay_sessions; dropTable tableName=workflow_steps; dropTable tableName=workflows	Drop old workflow/step tables replaced by synthetic_workflows/synthetic_nodes	\N	4.27.0	\N	\N	5117420281
005-recreate-replay-sessions	auto-navigator	db/changelog/005-migrate-replay-sessions.yaml	2026-04-02 11:10:20.372719	11	EXECUTED	9:43f9fdcab64a7cbcfb72774a5d3f86e6	createTable tableName=replay_sessions	Recreate replay_sessions referencing synthetic_workflows with current_node_id	\N	4.27.0	\N	\N	5117420281
006-create-node-parents-join-table	auto-navigator	db/changelog/006-dag-support.yaml	2026-04-05 14:23:42.691065	12	EXECUTED	9:e34eea100690435c9c76b14cf3b12933	createTable tableName=synthetic_node_parents; addPrimaryKey constraintName=pk_synthetic_node_parents, tableName=synthetic_node_parents; createIndex indexName=idx_snp_child, tableName=synthetic_node_parents; createIndex indexName=idx_snp_parent, ta...	Convert synthetic_nodes from tree (single parent) to DAG (multiple parents)	\N	4.27.0	\N	\N	5388222665
006-migrate-parent-data	auto-navigator	db/changelog/006-dag-support.yaml	2026-04-05 14:23:42.699322	13	EXECUTED	9:8b7bfee0b8b7c80dd4936ed270e97ca0	sql	Migrate existing parent_node_id into the join table	\N	4.27.0	\N	\N	5388222665
006-drop-old-parent-column	auto-navigator	db/changelog/006-dag-support.yaml	2026-04-05 14:23:42.706418	14	EXECUTED	9:19d58aa3c74c5c04bc7e5c6093b9ed31	dropIndex indexName=idx_synthetic_nodes_parent, tableName=synthetic_nodes; dropForeignKeyConstraint baseTableName=synthetic_nodes, constraintName=fk_syn_node_parent; dropColumn columnName=parent_node_id, tableName=synthetic_nodes	Drop legacy single-parent column	\N	4.27.0	\N	\N	5388222665
007-drop-step-order	auto-navigator	db/changelog/007-drop-step-order.yaml	2026-04-05 14:31:51.720876	15	EXECUTED	9:ce800b6c5be0225317868e6dddc76e2d	dropColumn columnName=step_order, tableName=synthetic_nodes	Remove step_order column — ordering is now determined by DAG topology, not a sequential counter	\N	4.27.0	\N	\N	5388711711
\.


--
-- Data for Name: databasechangeloglock; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.databasechangeloglock (id, locked, lockgranted, lockedby) FROM stdin;
1	f	\N	\N
\.


--
-- Data for Name: replay_sessions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.replay_sessions (id, workflow_id, status, current_node_id, variables, created_at, updated_at) FROM stdin;
e5d81889-e684-4b98-a442-cd23e1d292b4	1e3f8b73-2160-486f-a28c-ea0e395099a8	COMPLETED	\N	{"term": "wewr", "agree": "щл", "email": "dfgdfg", "phone": "34556465", "income": "3465465", "purpose": "r456r", "smsCode": "34345345", "loanTerm": "24", "birthDate": "6566-05-04", "last_name": "dssf", "creditType": "sffgdg", "first_name": "sdfsf", "loanAmount": "34535", "middle_name": "sdfsfd"}	2026-04-15 19:46:34.823981+00	2026-04-15 19:48:14.477153+00
9df6a3be-6fa9-44b5-b4a5-7add11dab1d2	1e3f8b73-2160-486f-a28c-ea0e395099a8	WAITING_INPUT	\N	{}	2026-04-15 19:52:07.937093+00	2026-04-15 19:52:09.138075+00
87e28689-4efc-4d2b-a4f3-67abad23bff4	1e3f8b73-2160-486f-a28c-ea0e395099a8	COMPLETED	\N	{"term": "24", "agree": "щл", "email": "ываывпвпа", "phone": "3445435", "income": "234242", "purpose": "цвыаыа", "smsCode": "2342344", "loanTerm": "24", "birthDate": "3333-03-12", "last_name": "вапвп", "creditType": "ваыва", "first_name": "вапвпа", "loanAmount": "23345345", "middle_name": "вапвапвп"}	2026-04-15 19:48:18.733221+00	2026-04-15 19:50:02.461935+00
3907a0c5-a3b1-4f42-be70-a326e31d05bd	1e3f8b73-2160-486f-a28c-ea0e395099a8	WAITING_INPUT	\N	{"email": "фывввф", "phone": "1213313", "income": "23234234", "birthDate": "1333-03-12", "last_name": "цуыыав", "first_name": "ывааываыав", "middle_name": "ываыыаыав", "__click_branch_27f6c262-f3c1-4aeb-9627-0619d70b62c8": "48dcfbb2-e035-469f-b8bf-47422378b182"}	2026-04-15 19:53:34.619854+00	2026-04-15 19:54:11.161829+00
723407bd-88e3-420a-a0eb-4f13cd55019f	1e3f8b73-2160-486f-a28c-ea0e395099a8	FAILED	\N	{"email": "ываываа", "phone": "234243", "income": "23424", "smsCode": "42424", "birthDate": "2344-04-23", "last_name": "ыввыа", "first_name": "ываывааы", "middle_name": "ываыаы", "__click_branch_27f6c262-f3c1-4aeb-9627-0619d70b62c8": "65f0109b-d60c-4eab-973e-1c6130b3aef1"}	2026-04-15 19:51:14.73793+00	2026-04-15 19:51:55.002119+00
\.


--
-- Data for Name: synthetic_node_parents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.synthetic_node_parents (child_node_id, parent_node_id) FROM stdin;
b97f2aee-ccfa-4ba5-b1e0-4e4e7d1f7381	5aa785f9-dae5-4366-9c02-40d3b65b407c
f3a64958-cd88-4e66-9649-2e3c63669559	b97f2aee-ccfa-4ba5-b1e0-4e4e7d1f7381
ee0e36a8-21e3-45ae-b5b2-34d74b23fd4e	f3a64958-cd88-4e66-9649-2e3c63669559
4ddc2d85-5b8e-49d7-a239-25d06c8ecffe	ee0e36a8-21e3-45ae-b5b2-34d74b23fd4e
af7f237e-7d8d-4c8a-94a6-30db37c47ee2	4ddc2d85-5b8e-49d7-a239-25d06c8ecffe
90b43c31-fdc1-4a95-811b-0635aac53ce2	af7f237e-7d8d-4c8a-94a6-30db37c47ee2
6e0f73bc-fd41-4525-8142-0f4ff62bab9b	90b43c31-fdc1-4a95-811b-0635aac53ce2
67cc09d8-2570-4d06-9840-e296db956103	6e0f73bc-fd41-4525-8142-0f4ff62bab9b
a443239e-cb75-4fc5-8093-d387aa0e15d4	67cc09d8-2570-4d06-9840-e296db956103
46a3261f-840c-447b-be8e-336456e99d4d	a443239e-cb75-4fc5-8093-d387aa0e15d4
3a64a37b-972b-4cc2-b15e-bba3e5894941	46a3261f-840c-447b-be8e-336456e99d4d
cf58515d-2e1e-4ff3-b761-79c0859f9404	3a64a37b-972b-4cc2-b15e-bba3e5894941
aefac961-be0f-45cd-9b6b-d21d5d75e7da	cf58515d-2e1e-4ff3-b761-79c0859f9404
a08d5b8f-166b-47e2-aff4-aea40e704c0f	aefac961-be0f-45cd-9b6b-d21d5d75e7da
146b5724-e21a-4042-a740-ca0a4bb7c60b	a08d5b8f-166b-47e2-aff4-aea40e704c0f
f52f8b07-1a1b-4120-aba2-1fcc1888091f	146b5724-e21a-4042-a740-ca0a4bb7c60b
8c0bceb6-a624-4a3f-a507-6a558ddad185	f52f8b07-1a1b-4120-aba2-1fcc1888091f
e8ba2174-c564-47cf-854c-797f2c47d46c	8c0bceb6-a624-4a3f-a507-6a558ddad185
f045283c-b394-406f-9d29-5a251df3e175	e8ba2174-c564-47cf-854c-797f2c47d46c
35718616-016f-4c63-8a21-2d75ea6d4cda	f045283c-b394-406f-9d29-5a251df3e175
4273076d-289d-4683-8fff-7c6670aad9ca	35718616-016f-4c63-8a21-2d75ea6d4cda
aae941fc-ef8c-40b4-b123-e4400b690db2	4273076d-289d-4683-8fff-7c6670aad9ca
73e1346a-3b24-4ff4-add1-324268f31a13	aae941fc-ef8c-40b4-b123-e4400b690db2
70e9773c-6cf3-4755-84ef-d2a452a00f3d	73e1346a-3b24-4ff4-add1-324268f31a13
91e0f74b-6789-4fbe-82a0-6d080381d1fd	ee0e36a8-21e3-45ae-b5b2-34d74b23fd4e
3dfa4f12-1fb5-409e-8a05-151053ea95df	91e0f74b-6789-4fbe-82a0-6d080381d1fd
1f267fd3-48a2-4d70-aa18-6ce480f0fdbc	3dfa4f12-1fb5-409e-8a05-151053ea95df
27f6c262-f3c1-4aeb-9627-0619d70b62c8	1f267fd3-48a2-4d70-aa18-6ce480f0fdbc
65f0109b-d60c-4eab-973e-1c6130b3aef1	27f6c262-f3c1-4aeb-9627-0619d70b62c8
9cfe3284-1d30-466c-836f-f383b2bf42b3	65f0109b-d60c-4eab-973e-1c6130b3aef1
4f2ddc02-3a62-47a4-9da9-69a3a1358e31	9cfe3284-1d30-466c-836f-f383b2bf42b3
aac6ec07-7476-494c-a23a-218d7c0d7dcd	4f2ddc02-3a62-47a4-9da9-69a3a1358e31
fb579840-b380-45fa-b160-ae36dd6c091f	aac6ec07-7476-494c-a23a-218d7c0d7dcd
5ed4234c-fbbb-4a55-99ff-20028aa3a98c	fb579840-b380-45fa-b160-ae36dd6c091f
49e8516b-058a-45a2-a412-aadd9cd3fe10	5ed4234c-fbbb-4a55-99ff-20028aa3a98c
e3d466a6-e707-4c03-a367-bc44395b1bfb	49e8516b-058a-45a2-a412-aadd9cd3fe10
106b28e8-2745-4e79-beb0-837c9fdd2e90	e3d466a6-e707-4c03-a367-bc44395b1bfb
7168f929-72a8-46c0-ba39-272c86f2eb11	106b28e8-2745-4e79-beb0-837c9fdd2e90
cd802f47-d625-4127-a1e5-9705ceb3662f	7168f929-72a8-46c0-ba39-272c86f2eb11
5228c6d6-742d-4e1e-abbd-07c73b42cdc6	cd802f47-d625-4127-a1e5-9705ceb3662f
eadac698-525b-4975-9b44-7bc65356d1c5	5228c6d6-742d-4e1e-abbd-07c73b42cdc6
0c608405-b9c1-403c-857d-d1fdba8c50d7	eadac698-525b-4975-9b44-7bc65356d1c5
b5b4e9a7-5d93-45e3-a3b7-12cf6178cd88	0c608405-b9c1-403c-857d-d1fdba8c50d7
5e5f3d44-470c-4c50-9a47-591065b4f3cf	b5b4e9a7-5d93-45e3-a3b7-12cf6178cd88
ce237c63-fd7d-4a11-a4a7-23133c9013bd	5e5f3d44-470c-4c50-9a47-591065b4f3cf
a51cfb8c-91aa-412e-a4fe-8d03e6791714	ce237c63-fd7d-4a11-a4a7-23133c9013bd
8d34d8a4-d989-4adf-a976-f35ce03da06a	a51cfb8c-91aa-412e-a4fe-8d03e6791714
8fd05d57-aa11-4c62-9363-672f31251436	8d34d8a4-d989-4adf-a976-f35ce03da06a
5af23555-4725-4baf-af4b-22180a5bb52b	8fd05d57-aa11-4c62-9363-672f31251436
26aa3015-9357-465d-9235-561fe218a641	5af23555-4725-4baf-af4b-22180a5bb52b
15e26b3b-7e06-46d2-8db2-ab862cab930d	26aa3015-9357-465d-9235-561fe218a641
71e2b667-931a-4b38-9ef2-da4cd672dc94	15e26b3b-7e06-46d2-8db2-ab862cab930d
9014cd3e-bcca-42a0-9d02-9de988eeb4af	71e2b667-931a-4b38-9ef2-da4cd672dc94
6665cc88-788e-4548-906c-1f7931a0eb2a	9014cd3e-bcca-42a0-9d02-9de988eeb4af
51aa2cb7-3e20-4919-bf33-ec61309a2b18	6665cc88-788e-4548-906c-1f7931a0eb2a
577c3005-1a1f-4270-82f6-70572eae4391	51aa2cb7-3e20-4919-bf33-ec61309a2b18
84595152-1c1e-4cf8-8870-c5836aae4e06	577c3005-1a1f-4270-82f6-70572eae4391
6a57595c-4cfe-4684-95dc-066873990219	84595152-1c1e-4cf8-8870-c5836aae4e06
6e70df67-5386-4b99-ad6e-69b670307e49	27f6c262-f3c1-4aeb-9627-0619d70b62c8
3b5726df-ada1-4007-839b-53028ed6a262	6e70df67-5386-4b99-ad6e-69b670307e49
9d5c6a3a-db20-4172-8f23-5ae31728dbd7	3b5726df-ada1-4007-839b-53028ed6a262
65954a91-a35d-4890-9186-0d1b414d1c80	9d5c6a3a-db20-4172-8f23-5ae31728dbd7
40ebe074-1dbc-49b2-ba4b-7f38d3874244	65954a91-a35d-4890-9186-0d1b414d1c80
64235508-5291-4043-baf0-a9a54a1f273a	40ebe074-1dbc-49b2-ba4b-7f38d3874244
1beac06d-4c0a-4d40-81b0-08bdd524ee2f	64235508-5291-4043-baf0-a9a54a1f273a
72b5673c-42db-4944-808b-679ef8de1823	1beac06d-4c0a-4d40-81b0-08bdd524ee2f
c6a5a53d-1d4f-4ad2-815a-3113bc6a459a	72b5673c-42db-4944-808b-679ef8de1823
f0f21367-e5f3-4f65-a769-577e376a6237	c6a5a53d-1d4f-4ad2-815a-3113bc6a459a
cb96ae1c-97f4-4d2a-96b0-0af533e4e82d	f0f21367-e5f3-4f65-a769-577e376a6237
0dacb6d4-5831-4917-b43a-ff91e41c3fe2	cb96ae1c-97f4-4d2a-96b0-0af533e4e82d
77e948a0-3546-4b49-9383-89701d37888c	0dacb6d4-5831-4917-b43a-ff91e41c3fe2
c2deffc6-3220-428e-83ba-27de64b9fd5d	77e948a0-3546-4b49-9383-89701d37888c
7ab058b9-b1bb-4030-8e8f-94e90d2574ec	c2deffc6-3220-428e-83ba-27de64b9fd5d
c0f30f45-315c-4ea7-a3e2-50eb103488e3	7ab058b9-b1bb-4030-8e8f-94e90d2574ec
86de195e-a2ff-44ed-8a5d-d42ceadba1d6	c0f30f45-315c-4ea7-a3e2-50eb103488e3
859e434a-9203-43bd-b77d-5607053a4be1	86de195e-a2ff-44ed-8a5d-d42ceadba1d6
48dcfbb2-e035-469f-b8bf-47422378b182	27f6c262-f3c1-4aeb-9627-0619d70b62c8
14ea5ace-0cca-400a-b410-4e6d646380bf	48dcfbb2-e035-469f-b8bf-47422378b182
45e571e5-0dea-4ae6-b779-1cf1e0f4e87f	14ea5ace-0cca-400a-b410-4e6d646380bf
c38a4241-889d-4109-a255-403f99d33004	45e571e5-0dea-4ae6-b779-1cf1e0f4e87f
637abb81-adaf-439e-b2ee-80ad35f1b632	c38a4241-889d-4109-a255-403f99d33004
02600241-2345-421d-ac68-f30d076da6da	637abb81-adaf-439e-b2ee-80ad35f1b632
c3ad8d1f-459a-424b-83af-718035a69b3f	02600241-2345-421d-ac68-f30d076da6da
808ebd2e-5e3b-426b-a6f9-f83ffc3f4b80	c3ad8d1f-459a-424b-83af-718035a69b3f
f451e11e-2424-4ff0-a65d-ead8f3748eca	808ebd2e-5e3b-426b-a6f9-f83ffc3f4b80
9b7f35cd-8e48-4851-95e1-2b908389c162	f451e11e-2424-4ff0-a65d-ead8f3748eca
6d433c57-d17c-4b5d-af03-5b5020c58d9f	9b7f35cd-8e48-4851-95e1-2b908389c162
15755a95-1f65-42fa-83cd-9603adca109e	6d433c57-d17c-4b5d-af03-5b5020c58d9f
98ecbbe3-a40a-4b16-8a67-cf3cf40f872d	15755a95-1f65-42fa-83cd-9603adca109e
b3164ffa-6e16-4353-a2a6-8c95a9045559	98ecbbe3-a40a-4b16-8a67-cf3cf40f872d
929c9f5b-8cea-4810-8af0-5b6f50aba14a	b3164ffa-6e16-4353-a2a6-8c95a9045559
6744499e-cd6e-4a5f-bb31-b9da047427e4	929c9f5b-8cea-4810-8af0-5b6f50aba14a
c3a6fa69-99db-44b1-8c18-9ddbf90deafa	6744499e-cd6e-4a5f-bb31-b9da047427e4
370a29ff-1699-4fcd-9c7c-e46ff6558fd5	c3a6fa69-99db-44b1-8c18-9ddbf90deafa
18d8392b-0f29-40fa-984e-368e824856c4	370a29ff-1699-4fcd-9c7c-e46ff6558fd5
9fa406f7-f92a-4f3c-bb98-f83622bef671	18d8392b-0f29-40fa-984e-368e824856c4
\.


--
-- Data for Name: synthetic_nodes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.synthetic_nodes (id, synthetic_workflow_id, action_type, url, target_text, container_hint, css_selector, xpath, element_tag, value, event_key, is_variable, variable_name, is_branch_point, branch_condition, hit_count, moderation_status, semantic_info, select_options) FROM stdin;
65f0109b-d60c-4eab-973e-1c6130b3aef1	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	📱	Способ идентификации	span	/body/div/div[1]/main/section/div/fieldset[4]/div/div[2]/span[1]	SPAN	\N	\N	f	\N	f	\N	1	APPROVED	{"parentText": "📱По телефону", "textContent": "📱"}	\N
9cfe3284-1d30-466c-836f-f383b2bf42b3	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Персональные данные	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
4f2ddc02-3a62-47a4-9da9-69a3a1358e31	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Код из SMS *	Подтверждение номера	input[name="smsCode"]	/body/div[1]/div[1]/main/section/div/fieldset/label/input	INPUT	{smsCode}	\N	t	smsCode	f	\N	1	APPROVED	{"name": "smsCode", "type": "text", "labelText": "Код из SMS *", "parentText": "Код из SMS *", "placeholder": "1234"}	\N
aac6ec07-7476-494c-a23a-218d7c0d7dcd	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Идентификация: По телефону	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
fb579840-b380-45fa-b160-ae36dd6c091f	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Сумма кредита *	Условия кредитования	input[name="loanAmount"]	/body/div/div[1]/main/section/div/fieldset/label[1]/input	INPUT	{amount}	\N	t	amount	f	\N	1	APPROVED	{"name": "loanAmount", "type": "number", "labelText": "Сумма кредита *", "parentText": "Сумма кредита *", "placeholder": "500000"}	\N
5228c6d6-742d-4e1e-abbd-07c73b42cdc6	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f		1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
0c608405-b9c1-403c-857d-d1fdba8c50d7	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f		1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
b5b4e9a7-5d93-45e3-a3b7-12cf6178cd88	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
ce237c63-fd7d-4a11-a4a7-23133c9013bd	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	education	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
71e2b667-931a-4b38-9ef2-da4cd672dc94	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Далее	Параметры кредита	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадДалее", "textContent": "Далее"}	\N
51aa2cb7-3e20-4919-bf33-ec61309a2b18	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	input[name="agree"]	/body/div/div[1]/main/section/div/label/input	INPUT	{agree}	\N	t	agree	f	\N	1	APPROVED	{"name": "agree", "type": "checkbox", "labelText": "Согласие на обработку персональных данных", "parentText": "Согласие на обработку персональных данных"}	\N
5af23555-4725-4baf-af4b-22180a5bb52b	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
6e70df67-5386-4b99-ad6e-69b670307e49	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	🪪Паспорт РФ	Способ идентификации	div	/body/div/div[1]/main/section/div/fieldset[4]/div/div[1]	DIV	\N	\N	f	\N	f	\N	1	APPROVED	{"parentText": "🪪Паспорт РФ📱По телефону🚗Водительские права🏛Госуслуги", "textContent": "🪪Паспорт РФ"}	\N
3b5726df-ada1-4007-839b-53028ed6a262	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Персональные данные	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
5aa785f9-dae5-4366-9c02-40d3b65b407c	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Оформить кредит	Выберите продукт	button	/body/div/div[1]/main/section/button	BUTTON	\N	\N	f	\N	f	\N	4	APPROVED	{"type": "submit", "parentText": "Выберите продуктКредит наличнымиДо 5 000 000 руб. на любые целиИпотекаОт 4.5% годовыхВкладДо 18% годовыхКредитная картаДо 120 дней без процентовОформить кредит", "textContent": "Оформить кредит"}	\N
4ddc2d85-5b8e-49d7-a239-25d06c8ecffe	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Дата рождения *	Контакты	input[name="birthDate"]	/body/div/div[1]/main/section/div/fieldset[2]/label[1]/input	INPUT	\N	\N	f	\N	f	\N	1	APPROVED	{"name": "birthDate", "type": "date", "labelText": "Дата рождения *", "parentText": "Дата рождения *"}	\N
a443239e-cb75-4fc5-8093-d387aa0e15d4	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	📱	Способ идентификации	span	/body/div/div[1]/main/section/div/fieldset[4]/div/div[2]/span[1]	SPAN	\N	\N	f	\N	f	\N	1	APPROVED	{"parentText": "📱По телефону", "textContent": "📱"}	\N
b97f2aee-ccfa-4ba5-b1e0-4e4e7d1f7381	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Фамилия *	ФИО	input[name="lastName"]	/body/div/div[1]/main/section/div/fieldset[1]/label[1]/input	INPUT	{last_name}	\N	t	last_name	f	\N	4	APPROVED	{"name": "lastName", "type": "text", "labelText": "Фамилия *", "parentText": "Фамилия *", "placeholder": "Иванов"}	\N
f3a64958-cd88-4e66-9649-2e3c63669559	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Имя *	ФИО	input[name="firstName"]	/body/div/div[1]/main/section/div/fieldset[1]/label[2]/input	INPUT	{first_name}	\N	t	first_name	f	\N	4	APPROVED	{"name": "firstName", "type": "text", "labelText": "Имя *", "parentText": "Имя *", "placeholder": "Иван"}	\N
ee0e36a8-21e3-45ae-b5b2-34d74b23fd4e	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Отчество	ФИО	input[name="middleName"]	/body/div/div[1]/main/section/div/fieldset[1]/label[3]/input	INPUT	{middle_name}	\N	t	middle_name	f	\N	4	APPROVED	{"name": "middleName", "type": "text", "labelText": "Отчество", "parentText": "Отчество", "placeholder": "Иванович"}	\N
a08d5b8f-166b-47e2-aff4-aea40e704c0f	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{term}	\N	t	term	f	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
146b5724-e21a-4042-a740-ca0a4bb7c60b	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{loanTerm}	\N	t	loanTerm	t	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	[{"text": "Выберите срок", "value": ""}, {"text": "12 месяцев", "value": "12"}, {"text": "24 месяца", "value": "24"}, {"text": "36 месяцев", "value": "36"}, {"text": "60 месяцев", "value": "60"}]
35718616-016f-4c63-8a21-2d75ea6d4cda	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Далее	Параметры кредита	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадДалее", "textContent": "Далее"}	\N
72b5673c-42db-4944-808b-679ef8de1823	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Идентификация: Паспорт РФ	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
c6a5a53d-1d4f-4ad2-815a-3113bc6a459a	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Сумма кредита *	Условия кредитования	input[name="loanAmount"]	/body/div/div[1]/main/section/div/fieldset/label[1]/input	INPUT	{loanAmount}	\N	t	loanAmount	f	\N	1	APPROVED	{"name": "loanAmount", "type": "number", "labelText": "Сумма кредита *", "parentText": "Сумма кредита *", "placeholder": "500000"}	\N
af7f237e-7d8d-4c8a-94a6-30db37c47ee2	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Дата рождения *	Контакты	input[name="birthDate"]	/body/div/div[1]/main/section/div/fieldset[2]/label[1]/input	INPUT	{birthDate}	\N	t	birthDate	f	\N	1	APPROVED	{"name": "birthDate", "type": "date", "labelText": "Дата рождения *", "parentText": "Дата рождения *"}	\N
90b43c31-fdc1-4a95-811b-0635aac53ce2	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Телефон *	Контакты	input[name="phone"]	/body/div/div[1]/main/section/div/fieldset[2]/label[2]/input	INPUT	{phone}	\N	t	phone	f	\N	1	APPROVED	{"name": "phone", "type": "tel", "labelText": "Телефон *", "parentText": "Телефон *", "placeholder": "+7 (900) 123-45-67"}	\N
6e0f73bc-fd41-4525-8142-0f4ff62bab9b	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Email	Контакты	input[name="email"]	/body/div/div[1]/main/section/div/fieldset[2]/label[3]/input	INPUT	{email}	\N	t	email	f	\N	1	APPROVED	{"name": "email", "type": "email", "labelText": "Email", "parentText": "Email", "placeholder": "ivan@example.com"}	\N
67cc09d8-2570-4d06-9840-e296db956103	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Ежемесячный доход *	Финансы	input[name="income"]	/body/div/div[1]/main/section/div/fieldset[3]/label/input	INPUT	{income}	\N	t	income	f	\N	1	APPROVED	{"name": "income", "type": "number", "labelText": "Ежемесячный доход *", "parentText": "Ежемесячный доход *", "placeholder": "100000"}	\N
46a3261f-840c-447b-be8e-336456e99d4d	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Персональные данные	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
3a64a37b-972b-4cc2-b15e-bba3e5894941	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Код из SMS *	Подтверждение номера	input[name="smsCode"]	/body/div[1]/div[1]/main/section/div/fieldset/label/input	INPUT	{smsCode}	\N	t	smsCode	f	\N	1	APPROVED	{"name": "smsCode", "type": "text", "labelText": "Код из SMS *", "parentText": "Код из SMS *", "placeholder": "1234"}	\N
cf58515d-2e1e-4ff3-b761-79c0859f9404	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Идентификация: По телефону	button	/body/div[1]/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
aefac961-be0f-45cd-9b6b-d21d5d75e7da	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Сумма кредита *	Условия кредитования	input[name="loanAmount"]	/body/div/div[1]/main/section/div/fieldset/label[1]/input	INPUT	{loanAmount}	\N	t	loanAmount	f	\N	1	APPROVED	{"name": "loanAmount", "type": "number", "labelText": "Сумма кредита *", "parentText": "Сумма кредита *", "placeholder": "500000"}	\N
f52f8b07-1a1b-4120-aba2-1fcc1888091f	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	\N	\N	f	\N	f	24	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
8c0bceb6-a624-4a3f-a507-6a558ddad185	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
f045283c-b394-406f-9d29-5a251df3e175	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	general	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
4273076d-289d-4683-8fff-7c6670aad9ca	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Опишите цель кредита *	Цель кредита	textarea[name="loanPurpose"]	/body/div/div[1]/main/section/div/fieldset/label/textarea	TEXTAREA	{purpose}	\N	t	purpose	f	\N	1	APPROVED	{"name": "loanPurpose", "type": "textarea", "labelText": "Опишите цель кредита *", "parentText": "Опишите цель кредита *", "placeholder": "Ремонт квартиры, покупка мебели..."}	\N
aae941fc-ef8c-40b4-b123-e4400b690db2	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	label	/body/div/div[1]/main/section/div/label	LABEL	\N	\N	f	\N	f	\N	1	APPROVED	{"labelText": "Согласие на обработку персональных данных", "parentText": "Цель кредитаОпишите цель кредита *sdfsdgfdfgСогласие на обработку персональных данныхНазадЗавершить оформление кредита", "textContent": "Согласие на обработку персональных данных"}	\N
73e1346a-3b24-4ff4-add1-324268f31a13	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	input[name="agree"]	/body/div/div[1]/main/section/div/label/input	INPUT	{agree}	\N	t	agree	f	\N	1	APPROVED	{"name": "agree", "type": "checkbox", "labelText": "Согласие на обработку персональных данных", "parentText": "Согласие на обработку персональных данных"}	\N
70e9773c-6cf3-4755-84ef-d2a452a00f3d	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Завершить оформление кредита	Кредит общего назначения	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадЗавершить оформление кредита", "textContent": "Завершить оформление кредита"}	\N
e8ba2174-c564-47cf-854c-797f2c47d46c	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
5ed4234c-fbbb-4a55-99ff-20028aa3a98c	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	\N	\N	f	\N	f	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
49e8516b-058a-45a2-a412-aadd9cd3fe10	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{term}	\N	t	term	f	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
106b28e8-2745-4e79-beb0-837c9fdd2e90	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	\N	\N	f	\N	f	24	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
7168f929-72a8-46c0-ba39-272c86f2eb11	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
a51cfb8c-91aa-412e-a4fe-8d03e6791714	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Далее	Параметры кредита	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадДалее", "textContent": "Далее"}	\N
8d34d8a4-d989-4adf-a976-f35ce03da06a	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Назад	Кредит на образование	button	/body/div/div[1]/main/section/div/div/button[1]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадЗавершить оформление", "textContent": "Назад"}	\N
8fd05d57-aa11-4c62-9363-672f31251436	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
26aa3015-9357-465d-9235-561fe218a641	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	general	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
15e26b3b-7e06-46d2-8db2-ab862cab930d	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	НазадДалее	Параметры кредита	div	/body/div/div[1]/main/section/div/div	DIV	\N	\N	f	\N	f	\N	1	APPROVED	{"parentText": "Условия кредитованияСумма кредита *Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцевТип кредита *Выберите типОбразованиеАвтокредитОбщего назначенияНазадДалее", "textContent": "НазадДалее"}	\N
9014cd3e-bcca-42a0-9d02-9de988eeb4af	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Опишите цель кредита *	Цель кредита	textarea[name="loanPurpose"]	/body/div/div[1]/main/section/div/fieldset/label/textarea	TEXTAREA	{purpose}	\N	t	purpose	f	\N	1	APPROVED	{"name": "loanPurpose", "type": "textarea", "labelText": "Опишите цель кредита *", "parentText": "Опишите цель кредита *sdfsdgfdfg", "placeholder": "Ремонт квартиры, покупка мебели...", "textContent": "sdfsdgfdfg"}	\N
6665cc88-788e-4548-906c-1f7931a0eb2a	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	label	/body/div/div[1]/main/section/div/label	LABEL	\N	\N	f	\N	f	\N	1	APPROVED	{"labelText": "Согласие на обработку персональных данных", "parentText": "Цель кредитаОпишите цель кредита *r456rСогласие на обработку персональных данныхНазадЗавершить оформление кредита", "textContent": "Согласие на обработку персональных данных"}	\N
577c3005-1a1f-4270-82f6-70572eae4391	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	label	/body/div/div[1]/main/section/div/label	LABEL	\N	\N	f	\N	f	\N	1	APPROVED	{"labelText": "Согласие на обработку персональных данных", "parentText": "Цель кредитаОпишите цель кредита *r456rСогласие на обработку персональных данныхНазадЗавершить оформление кредита", "textContent": "Согласие на обработку персональных данных"}	\N
84595152-1c1e-4cf8-8870-c5836aae4e06	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	input[name="agree"]	/body/div/div[1]/main/section/div/label/input	INPUT	{agree}	\N	t	agree	f	\N	1	APPROVED	{"name": "agree", "type": "checkbox", "labelText": "Согласие на обработку персональных данных", "parentText": "Согласие на обработку персональных данных"}	\N
6a57595c-4cfe-4684-95dc-066873990219	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Завершить оформление кредита	Кредит общего назначения	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадЗавершить оформление кредита", "textContent": "Завершить оформление кредита"}	\N
e3d466a6-e707-4c03-a367-bc44395b1bfb	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{loanTerm}	\N	t	loanTerm	t	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	[{"text": "Выберите срок", "value": ""}, {"text": "12 месяцев", "value": "12"}, {"text": "24 месяца", "value": "24"}, {"text": "36 месяцев", "value": "36"}, {"text": "60 месяцев", "value": "60"}]
cd802f47-d625-4127-a1e5-9705ceb3662f	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
eadac698-525b-4975-9b44-7bc65356d1c5	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
5e5f3d44-470c-4c50-9a47-591065b4f3cf	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
9d5c6a3a-db20-4172-8f23-5ae31728dbd7	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Серия *	Паспорт РФ	input[name="passportSeries"]	/body/div/div[1]/main/section/div/fieldset[1]/label[1]/input	INPUT	{passportSeries}	\N	t	passportSeries	f	\N	1	APPROVED	{"name": "passportSeries", "type": "text", "labelText": "Серия *", "parentText": "Серия *", "placeholder": "4510"}	\N
65954a91-a35d-4890-9186-0d1b414d1c80	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Номер *	Паспорт РФ	input[name="passportNumber"]	/body/div/div[1]/main/section/div/fieldset[1]/label[2]/input	INPUT	{passportNumber}	\N	t	passportNumber	f	\N	1	APPROVED	{"name": "passportNumber", "type": "text", "labelText": "Номер *", "parentText": "Номер *", "placeholder": "123456"}	\N
40ebe074-1dbc-49b2-ba4b-7f38d3874244	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Дата выдачи *	Паспорт РФ	input[name="issueDate"]	/body/div/div[1]/main/section/div/fieldset[1]/label[3]/input	INPUT	{issueDate}	\N	t	issueDate	f	\N	1	APPROVED	{"name": "issueDate", "type": "date", "labelText": "Дата выдачи *", "parentText": "Дата выдачи *"}	\N
64235508-5291-4043-baf0-a9a54a1f273a	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Кем выдан *	Паспорт РФ	input[name="issuedBy"]	/body/div/div[1]/main/section/div/fieldset[1]/label[4]/input	INPUT	{issued_by}	\N	t	issued_by	f	\N	1	APPROVED	{"name": "issuedBy", "type": "text", "labelText": "Кем выдан *", "parentText": "Кем выдан *", "placeholder": "ОВД района..."}	\N
1beac06d-4c0a-4d40-81b0-08bdd524ee2f	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Полный адрес *	Адрес регистрации	textarea[name="regAddress"]	/body/div/div[1]/main/section/div/fieldset[2]/label/textarea	TEXTAREA	{address}	\N	t	address	f	\N	1	APPROVED	{"name": "regAddress", "type": "textarea", "labelText": "Полный адрес *", "parentText": "Полный адрес *", "placeholder": "г. Москва, ул. Примерная, д. 1, кв. 1"}	\N
f0f21367-e5f3-4f65-a769-577e376a6237	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{term}	\N	t	term	f	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
0dacb6d4-5831-4917-b43a-ff91e41c3fe2	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	\N	\N	f	\N	f	36	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
77e948a0-3546-4b49-9383-89701d37888c	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
c2deffc6-3220-428e-83ba-27de64b9fd5d	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Далее	Параметры кредита	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадДалее", "textContent": "Далее"}	\N
7ab058b9-b1bb-4030-8e8f-94e90d2574ec	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Опишите цель кредита *	Цель кредита	textarea[name="loanPurpose"]	/body/div/div[1]/main/section/div/fieldset/label/textarea	TEXTAREA	{purpose}	\N	t	purpose	f	\N	1	APPROVED	{"name": "loanPurpose", "type": "textarea", "labelText": "Опишите цель кредита *", "parentText": "Опишите цель кредита *цвыаыа", "placeholder": "Ремонт квартиры, покупка мебели...", "textContent": "цвыаыа"}	\N
c0f30f45-315c-4ea7-a3e2-50eb103488e3	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	label	/body/div/div[1]/main/section/div/label	LABEL	\N	\N	f	\N	f	\N	1	APPROVED	{"labelText": "Согласие на обработку персональных данных", "parentText": "Цель кредитаОпишите цель кредита *цвыаыацукСогласие на обработку персональных данныхНазадЗавершить оформление кредита", "textContent": "Согласие на обработку персональных данных"}	\N
86de195e-a2ff-44ed-8a5d-d42ceadba1d6	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	input[name="agree"]	/body/div/div[1]/main/section/div/label/input	INPUT	{agree}	\N	t	agree	f	\N	1	APPROVED	{"name": "agree", "type": "checkbox", "labelText": "Согласие на обработку персональных данных", "parentText": "Согласие на обработку персональных данных"}	\N
859e434a-9203-43bd-b77d-5607053a4be1	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Завершить оформление кредита	Кредит общего назначения	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадЗавершить оформление кредита", "textContent": "Завершить оформление кредита"}	\N
cb96ae1c-97f4-4d2a-96b0-0af533e4e82d	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{loanTerm}	\N	t	loanTerm	t	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	[{"text": "Выберите срок", "value": ""}, {"text": "12 месяцев", "value": "12"}, {"text": "24 месяца", "value": "24"}, {"text": "36 месяцев", "value": "36"}, {"text": "60 месяцев", "value": "60"}]
c38a4241-889d-4109-a255-403f99d33004	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Дата выдачи *	Водительское удостоверение	input[name="licenseIssueDate"]	/body/div/div[1]/main/section/div/fieldset/label[2]/input	INPUT	{licenseIssueDate}	\N	t	licenseIssueDate	f	\N	1	APPROVED	{"name": "licenseIssueDate", "type": "date", "labelText": "Дата выдачи *", "parentText": "Дата выдачи *"}	\N
637abb81-adaf-439e-b2ee-80ad35f1b632	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Категория *	Водительское удостоверение	select[name="licenseCategory"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{licenseCategory}	\N	t	licenseCategory	f	\N	1	APPROVED	{"name": "licenseCategory", "type": "select-one", "labelText": "Категория *", "parentText": "Категория *Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы", "textContent": "Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы"}	\N
c3ad8d1f-459a-424b-83af-718035a69b3f	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Категория *	Водительское удостоверение	select[name="licenseCategory"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	B	1	APPROVED	{"name": "licenseCategory", "type": "select-one", "labelText": "Категория *", "parentText": "Категория *Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы", "textContent": "Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы"}	\N
808ebd2e-5e3b-426b-a6f9-f83ffc3f4b80	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Идентификация: Водительские права	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
f451e11e-2424-4ff0-a65d-ead8f3748eca	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Сумма кредита *	Условия кредитования	input[name="loanAmount"]	/body/div/div[1]/main/section/div/fieldset/label[1]/input	INPUT	{amount}	\N	t	amount	f	\N	1	APPROVED	{"name": "loanAmount", "type": "number", "labelText": "Сумма кредита *", "parentText": "Сумма кредита *", "placeholder": "500000"}	\N
91e0f74b-6789-4fbe-82a0-6d080381d1fd	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Дата рождения *	Контакты	input[name="birthDate"]	/body/div/div[1]/main/section/div/fieldset[2]/label[1]/input	INPUT	{birthDate}	\N	t	birthDate	f	\N	3	APPROVED	{"name": "birthDate", "type": "date", "labelText": "Дата рождения *", "parentText": "Дата рождения *"}	\N
3dfa4f12-1fb5-409e-8a05-151053ea95df	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Телефон *	Контакты	input[name="phone"]	/body/div/div[1]/main/section/div/fieldset[2]/label[2]/input	INPUT	{phone}	\N	t	phone	f	\N	3	APPROVED	{"name": "phone", "type": "tel", "labelText": "Телефон *", "parentText": "Телефон *", "placeholder": "+7 (900) 123-45-67"}	\N
1f267fd3-48a2-4d70-aa18-6ce480f0fdbc	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Email	Контакты	input[name="email"]	/body/div/div[1]/main/section/div/fieldset[2]/label[3]/input	INPUT	{email}	\N	t	email	f	\N	3	APPROVED	{"name": "email", "type": "email", "labelText": "Email", "parentText": "Email", "placeholder": "ivan@example.com"}	\N
27f6c262-f3c1-4aeb-9627-0619d70b62c8	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Ежемесячный доход *	Финансы	input[name="income"]	/body/div/div[1]/main/section/div/fieldset[3]/label/input	INPUT	{income}	\N	t	income	t	\N	3	APPROVED	{"name": "income", "type": "number", "labelText": "Ежемесячный доход *", "parentText": "Ежемесячный доход *", "placeholder": "100000"}	\N
48dcfbb2-e035-469f-b8bf-47422378b182	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	🚗	Способ идентификации	span	/body/div/div[1]/main/section/div/fieldset[4]/div/div[3]/span[1]	SPAN	\N	\N	f	\N	f	\N	1	APPROVED	{"parentText": "🚗Водительские права", "textContent": "🚗"}	\N
14ea5ace-0cca-400a-b410-4e6d646380bf	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Продолжить	Персональные данные	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадПродолжить", "textContent": "Продолжить"}	\N
6744499e-cd6e-4a5f-bb31-b9da047427e4	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Далее	Параметры кредита	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадДалее", "textContent": "Далее"}	\N
45e571e5-0dea-4ae6-b779-1cf1e0f4e87f	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Номер удостоверения *	Водительское удостоверение	input[name="licenseNumber"]	/body/div/div[1]/main/section/div/fieldset/label[1]/input	INPUT	{passport_number}	\N	t	passport_number	f	\N	1	APPROVED	{"name": "licenseNumber", "type": "text", "labelText": "Номер удостоверения *", "parentText": "Номер удостоверения *", "placeholder": "77 01 123456"}	\N
9b7f35cd-8e48-4851-95e1-2b908389c162	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{term}	\N	t	term	f	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
15755a95-1f65-42fa-83cd-9603adca109e	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	\N	\N	f	\N	f	60	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	\N
98ecbbe3-a40a-4b16-8a67-cf3cf40f872d	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	f	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
929c9f5b-8cea-4810-8af0-5b6f50aba14a	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	\N	\N	f	\N	f	general	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	\N
c3a6fa69-99db-44b1-8c18-9ddbf90deafa	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Опишите цель кредита *	Цель кредита	textarea[name="loanPurpose"]	/body/div/div[1]/main/section/div/fieldset/label/textarea	TEXTAREA	{purpose}	\N	t	purpose	f	\N	1	APPROVED	{"name": "loanPurpose", "type": "textarea", "labelText": "Опишите цель кредита *", "parentText": "Опишите цель кредита *", "placeholder": "Ремонт квартиры, покупка мебели..."}	\N
370a29ff-1699-4fcd-9c7c-e46ff6558fd5	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	label	/body/div/div[1]/main/section/div/label	LABEL	\N	\N	f	\N	f	\N	1	APPROVED	{"labelText": "Согласие на обработку персональных данных", "parentText": "Цель кредитаОпишите цель кредита *ц234234243Согласие на обработку персональных данныхНазадЗавершить оформление кредита", "textContent": "Согласие на обработку персональных данных"}	\N
18d8392b-0f29-40fa-984e-368e824856c4	1e3f8b73-2160-486f-a28c-ea0e395099a8	INPUT	http://localhost:3000/	Согласие на обработку персональных данных	Кредит общего назначения	input[name="agree"]	/body/div/div[1]/main/section/div/label/input	INPUT	{agree}	\N	t	agree	f	\N	1	APPROVED	{"name": "agree", "type": "checkbox", "labelText": "Согласие на обработку персональных данных", "parentText": "Согласие на обработку персональных данных"}	\N
9fa406f7-f92a-4f3c-bb98-f83622bef671	1e3f8b73-2160-486f-a28c-ea0e395099a8	CLICK	http://localhost:3000/	Завершить оформление кредита	Кредит общего назначения	button	/body/div/div[1]/main/section/div/div/button[2]	BUTTON	\N	\N	f	\N	f	\N	1	APPROVED	{"type": "submit", "parentText": "НазадЗавершить оформление кредита", "textContent": "Завершить оформление кредита"}	\N
02600241-2345-421d-ac68-f30d076da6da	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Категория *	Водительское удостоверение	select[name="licenseCategory"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{licenseCategory}	\N	t	licenseCategory	t	\N	1	APPROVED	{"name": "licenseCategory", "type": "select-one", "labelText": "Категория *", "parentText": "Категория *Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы", "textContent": "Выберите категориюA — мотоциклыB — легковыеC — грузовыеD — автобусы"}	[{"text": "Выберите категорию", "value": ""}, {"text": "A — мотоциклы", "value": "A"}, {"text": "B — легковые", "value": "B"}, {"text": "C — грузовые", "value": "C"}, {"text": "D — автобусы", "value": "D"}]
6d433c57-d17c-4b5d-af03-5b5020c58d9f	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Срок кредита *	Условия кредитования	select[name="loanTerm"]	/body/div/div[1]/main/section/div/fieldset/label[2]/select	SELECT	{loanTerm}	\N	t	loanTerm	t	\N	1	APPROVED	{"name": "loanTerm", "type": "select-one", "labelText": "Срок кредита *", "parentText": "Срок кредита *Выберите срок12 месяцев24 месяца36 месяцев60 месяцев", "textContent": "Выберите срок12 месяцев24 месяца36 месяцев60 месяцев"}	[{"text": "Выберите срок", "value": ""}, {"text": "12 месяцев", "value": "12"}, {"text": "24 месяца", "value": "24"}, {"text": "36 месяцев", "value": "36"}, {"text": "60 месяцев", "value": "60"}]
b3164ffa-6e16-4353-a2a6-8c95a9045559	1e3f8b73-2160-486f-a28c-ea0e395099a8	SELECT_CHANGE	http://localhost:3000/	Тип кредита *	Условия кредитования	select[name="creditType"]	/body/div/div[1]/main/section/div/fieldset/label[3]/select	SELECT	{creditType}	\N	t	creditType	t	\N	1	APPROVED	{"name": "creditType", "type": "select-one", "labelText": "Тип кредита *", "parentText": "Тип кредита *Выберите типОбразованиеАвтокредитОбщего назначения", "textContent": "Выберите типОбразованиеАвтокредитОбщего назначения"}	[{"text": "Выберите тип", "value": ""}, {"text": "Образование", "value": "education"}, {"text": "Автокредит", "value": "auto"}, {"text": "Общего назначения", "value": "general"}]
\.


--
-- Data for Name: synthetic_workflows; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.synthetic_workflows (id, product_key, name, description, sample_count, is_active, created_at, updated_at) FROM stdin;
1e3f8b73-2160-486f-a28c-ea0e395099a8	credit	Synthetic: credit	\N	4	t	2026-04-15 19:46:19.084662+00	2026-04-15 19:53:27.938795+00
\.


--
-- Name: databasechangeloglock databasechangeloglock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.databasechangeloglock
    ADD CONSTRAINT databasechangeloglock_pkey PRIMARY KEY (id);


--
-- Name: synthetic_node_parents pk_synthetic_node_parents; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_node_parents
    ADD CONSTRAINT pk_synthetic_node_parents PRIMARY KEY (child_node_id, parent_node_id);


--
-- Name: replay_sessions replay_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.replay_sessions
    ADD CONSTRAINT replay_sessions_pkey PRIMARY KEY (id);


--
-- Name: synthetic_nodes synthetic_nodes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_nodes
    ADD CONSTRAINT synthetic_nodes_pkey PRIMARY KEY (id);


--
-- Name: synthetic_workflows synthetic_workflows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_workflows
    ADD CONSTRAINT synthetic_workflows_pkey PRIMARY KEY (id);


--
-- Name: synthetic_workflows synthetic_workflows_product_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_workflows
    ADD CONSTRAINT synthetic_workflows_product_key_key UNIQUE (product_key);


--
-- Name: idx_snp_child; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_snp_child ON public.synthetic_node_parents USING btree (child_node_id);


--
-- Name: idx_snp_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_snp_parent ON public.synthetic_node_parents USING btree (parent_node_id);


--
-- Name: idx_synthetic_nodes_wf; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_synthetic_nodes_wf ON public.synthetic_nodes USING btree (synthetic_workflow_id);


--
-- Name: idx_synthetic_wf_product; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_synthetic_wf_product ON public.synthetic_workflows USING btree (product_key);


--
-- Name: replay_sessions fk_session_synthetic_workflow; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.replay_sessions
    ADD CONSTRAINT fk_session_synthetic_workflow FOREIGN KEY (workflow_id) REFERENCES public.synthetic_workflows(id);


--
-- Name: synthetic_node_parents fk_snp_child; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_node_parents
    ADD CONSTRAINT fk_snp_child FOREIGN KEY (child_node_id) REFERENCES public.synthetic_nodes(id);


--
-- Name: synthetic_node_parents fk_snp_parent; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_node_parents
    ADD CONSTRAINT fk_snp_parent FOREIGN KEY (parent_node_id) REFERENCES public.synthetic_nodes(id);


--
-- Name: synthetic_nodes fk_syn_node_workflow; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.synthetic_nodes
    ADD CONSTRAINT fk_syn_node_workflow FOREIGN KEY (synthetic_workflow_id) REFERENCES public.synthetic_workflows(id);


--
-- PostgreSQL database dump complete
--

\unrestrict 7ceJTboRozKPkORx6aTSRPgzkbcnIxqx9bbg87WgG0Cb35cz0WjviW7ZaK9NU2p

