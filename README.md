<div align="center">

# ⚡ Synth (`Distributed-Synth`)

**A distributed, Kubernetes-native AI web application builder & cloud IDE.**  
Prompt an AI React architect, watch code stream and persist across event-driven microservices, edit in an in-browser IDE, and launch isolated live preview sandboxes on demand.

🌐 **Live Demo:** [https://yg21.me](https://yg21.me)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-yg21.me-10B981?style=for-the-badge&logo=rocket&logoColor=white)](https://yg21.me)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Spring AI](https://img.shields.io/badge/Spring%20AI-2.0.0-6DB33F?style=for-the-badge&logo=spring&logoColor=white)](https://spring.io/projects/spring-ai)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Ready-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![Apache Kafka](https://img.shields.io/badge/Apache%20Kafka-7.5-231F20?style=for-the-badge&logo=apachekafka&logoColor=white)](https://kafka.apache.org/)

[Live App](https://yg21.me) • [Architecture](#-architecture) • [Core Features](#-core-features) • [Microservices](#-microservices--modules) • [Live Preview Sandbox](#-how-live-previews--ai-edits-work) • [Getting Started](#-getting-started-local-development) • [Kubernetes Deployment](#-kubernetes-deployment)

</div>

---

## ✨ Overview

**Synth** ([yg21.me](https://yg21.me)) is a full-stack, microservices-based AI development platform. Users describe what they want to build in a split-pane workspace, and an OpenAI-compatible LLM agent (powered by **Spring AI**) reads the existing project tree, streams structured code edits via **Server-Sent Events (SSE)**, persists files asynchronously via an idempotent **Apache Kafka Saga** into **MinIO** + **PostgreSQL**, and hot-reloads an isolated **Vite** dev server inside a pre-warmed **Kubernetes runner pod**.

---

## 🚀 Core Features

- **🤖 Context-Aware AI Code Generation (`intelligence-service`)**
  - Streams responses in real time over SSE (`POST /chat/stream`) using **Spring AI 2.0.0**.
  - Custom `FileTreeContextAdvisor` (`StreamAdvisor`) automatically injects the project's live `FILE_TREE` into the system context.
  - Exposes a `@Tool(name = "read_files")` function (`CodeGenerationTools`) so the model inspects existing files before modifying them.
  - Parses structured XML phases (`<message>`, `<tool>`, `<file path="...">`) and records per-user token usage.
- **🔄 Event-Driven Saga Persistence (`Kafka` + `MinIO`)**
  - File edits emitted by the LLM are dispatched as `FileStoreRequestEvent` messages on `file-storage-request-event`.
  - `workspace-service` guarantees idempotent writes via `ProcessedEvent` deduplication, uploads objects to **MinIO**, updates file metadata in **PostgreSQL**, and emits `FileStoreResponseEvent` ACKs on `file-store-responses`.
- **🐳 On-Demand Kubernetes Preview Sandboxes (`synth-previews`)**
  - Pre-warmed `runner-pool` pods pair a `node:20-alpine` Vite container with a `pgsty/mc` MinIO syncer sidecar.
  - Claimed pods run `mc mirror --watch` for continuous hot-sync from MinIO and serve live previews at `project-<id>.<preview-domain>`.
  - A dedicated Node.js wildcard proxy (`synth-me-proxy`) dynamically routes both HTTP and WebSocket HMR traffic using **Redis** route entries (`route:<hostname>` → `<podIP>:5173`).
- **🛡️ Multi-Namespace Network Isolation**
  - Strict Kubernetes `NetworkPolicy` manifests isolate `synth-core` from `synth-previews`.
  - Runner pods only accept ingress from `synth-me-proxy` on port `5173`, can reach DNS and MinIO (`9000`), and are blocked from private cluster CIDRs (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`).
- **👥 Project Workspaces & Role-Based Collaboration**
  - New projects scaffold automatically from the `react-vite-tailwind-daisyui-starter` template bucket in MinIO.
  - Team collaboration with `OWNER`, `EDITOR`, and `VIEWER` roles mapped to fine-grained permissions (`VIEW`, `EDIT`, `DELETE`, `MANAGE_MEMBERS`, `VIEW_MEMBERS`).
- **💳 Authentication & Stripe Billing (`account-service`)**
  - Stateless **JWT** authentication (`jjwt`) enforced at the **Spring Cloud Gateway** (`GatewayJwtAuthFilter`) and shared via `common-library`.
  - **Stripe** Checkout sessions, Customer Portal links, and signed webhook verification (`/webhooks/payment`) for subscription plans and daily AI token limits.
- **🖥️ Modern Web IDE (`Frontend`)**
  - Built with **React 18**, **Vite**, **Tailwind CSS**, and **shadcn/ui** (`Radix UI`).
  - Resizable panels combining an SSE markdown chat stream, interactive file tree, **CodeMirror 6** editor (JS/TS, CSS, JSON, One Dark / GitHub themes), and live preview iframe.

---

## 🏗️ Architecture

```mermaid
flowchart TB
    User(["Browser Client"]) -->|"HTTPS"| Ingress["NGINX Ingress"]

    Ingress -->|"yg21.me"| FE["Frontend SPA<br/>React + Vite + NGINX"]
    Ingress -->|"api.yg21.me"| GW["API Gateway<br/>Spring Cloud Gateway :8080"]
    Ingress -->|"*.previews.yg21.me"| Proxy["Wildcard Proxy<br/>Node.js + ioredis :80"]

    subgraph Core["Namespace synth-core"]
        FE
        Proxy
        GW -->|"/api/v1/account/*"| Acc["account-service :9050"]
        GW -->|"/api/v1/workspace/*"| WS["workspace-service :9020"]
        GW -->|"/api/v1/intelligence/*"| Intel["intelligence-service :9030"]

        Acc -.-> Config["config-service :8888"]
        WS -.-> Config
        Intel -.-> Config
        GW -.-> Config

        Acc -.-> Eureka["discovery-service :8761"]
        WS -.-> Eureka
        Intel -.-> Eureka
        GW -.-> Eureka

        Intel -->|"Feign: file tree & content"| WS
        Intel -->|"ChatClient + Tools"| LLM[("OpenAI-Compatible LLM")]
        Intel <-->|"Saga Request / ACK"| Kafka[("Apache Kafka 7.5")]
        Kafka <--> WS

        Acc --> PG[("PostgreSQL / pgvector :5432")]
        WS --> PG
        Intel --> PG
        WS --> MinIO[("MinIO Object Storage :9000")]
        WS -->|"Set route TTL 6h"| Redis[("Redis 7 :6379")]
        Proxy -->|"Lookup route"| Redis
        Acc -->|"Checkout & Webhooks"| Stripe(["Stripe API"])
    end

    subgraph Previews["Namespace synth-previews"]
        WS -->|"Fabric8 K8s Client<br/>Claim & Exec"| Runner["Runner Pod<br/>node:20-alpine :5173 + mc syncer"]
        Runner -->|"mc mirror --watch"| MinIO
        Proxy -->|"HTTP + WS HMR"| Runner
    end
```

---

## 🧩 Microservices & Modules

| Module | Path | Port | Responsibility |
| :--- | :--- | :---: | :--- |
| **Frontend** | [`Frontend/`](Frontend) | `80` | React 18 + TypeScript + Vite SPA with CodeMirror 6 IDE, SSE chat stream, shadcn/ui, and NGINX container. |
| **API Gateway** | [`backend/api-gateway/`](backend/api-gateway) | `8080` | Reactive Spring Cloud Gateway (`WebFlux`) with centralized `GatewayJwtAuthFilter` validation. |
| **Config Service** | [`backend/config-service/`](backend/config-service) | `8888` | Spring Cloud Config Server pulling centralized service configs from `yashapex/Synth-config-server`. |
| **Discovery Service** | [`backend/discovery-service/`](backend/discovery-service) | `8761` | Netflix Eureka service registry for local/non-K8s service discovery. |
| **Account Service** | [`backend/account-service/`](backend/account-service) | `9050` | User signup/login (JWT), subscription plans, Stripe Checkout/Portal, and webhook processing. |
| **Workspace Service** | [`backend/workspace-service/`](backend/workspace-service) | `9020` | Project CRUD, template scaffolding, MinIO file storage, RBAC member management, Kafka consumer, and K8s pod orchestration. |
| **Intelligence Service** | [`backend/intelligence-service/`](backend/intelligence-service) | `9030` | Spring AI SSE streaming, `read_files` tool calling, chat history/events, token usage tracking, and Saga orchestration. |
| **Common Library** | [`backend/common-library/`](backend/common-library) | — | Shared Maven library (`1.0.0`) containing DTOs, RBAC enums, Kafka event records, `JwtAuthFilter`, and exception auto-configuration. |
| **Wildcard Proxy** | [`backend/k8s/proxy/`](backend/k8s/proxy) | `80` | Lightweight Node.js HTTP & WebSocket reverse proxy mapping `*.previews.<domain>` to active runner pods via Redis. |

---

## ⚡ How Live Previews & AI Edits Work

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant UI as Frontend IDE
    participant Intel as intelligence-service
    participant Kafka as Apache Kafka
    participant WS as workspace-service
    participant MinIO as MinIO (S3)
    participant Redis as Redis
    participant Pod as K8s Runner Pod

    Dev->>UI: Send prompt ("Add a pricing section")
    UI->>Intel: POST /api/v1/intelligence/chat/stream (SSE)
    Intel->>WS: Fetch FILE_TREE & read_files()
    Intel-->>UI: Stream message, tool, and file XML chunks
    Intel->>Kafka: Publish FileStoreRequestEvent (file-storage-request-event)
    Kafka->>WS: Consume & deduplicate by sagaId
    WS->>MinIO: Put updated file under projects/{projectId}/
    WS->>Kafka: Publish FileStoreResponseEvent (file-store-responses)
    Kafka->>Intel: Confirm ChatEventStatus.CONFIRMED

    Dev->>UI: Click Deploy / Preview
    UI->>WS: POST /api/v1/workspace/projects/{id}/deploy
    WS->>Pod: Claim idle pod (status=busy, project-id={id})
    WS->>Pod: syncer: mc mirror --watch myminio/projects/{id}/ /app/
    WS->>Pod: runner: npm install && npm run dev -- --host 0.0.0.0 --port 5173
    WS->>Redis: SET route:project-{id}.{domain} {podIP}:5173 (EX 6h)
    WS-->>UI: Return preview URL (https://project-{id}.{domain})
```

---

## 🛠️ Tech Stack

- **Backend:** Java 21, Spring Boot `4.1.1`, Spring Cloud `2025.1.2` (Gateway WebFlux, Config, Eureka, OpenFeign), Spring AI `2.0.0` (OpenAI starter), Spring Security + `jjwt 0.12.6`, MapStruct, Lombok, Fabric8 Kubernetes Client `7.4.1`, Stripe Java SDK `31.1.0`, Jib `3.4.4`.
- **Frontend:** React 18, TypeScript 5.8, Vite 5.4, Tailwind CSS 3.4, shadcn/ui (Radix UI), TanStack React Query, CodeMirror 6, React Resizable Panels, Lucide Icons, Vitest.
- **Data & Messaging:** PostgreSQL (`pgvector`), Apache Kafka `7.5.0` (KRaft mode), MinIO, Redis 7.
- **Infrastructure:** Docker, Docker Compose, Kubernetes (Deployments, StatefulSets, RBAC, NetworkPolicies, NGINX Ingress), Node.js Wildcard Reverse Proxy.

---

## 🚀 Getting Started (Local Development)

### Prerequisites

- **Java 21+** & Maven (or bundled `./mvnw`)
- **Node.js 20+** & `npm`
- **Docker** & **Docker Compose**
- An OpenAI-compatible API key (`AI_API_KEY`) and Stripe test keys (for billing endpoints)
- Access to a Kubernetes cluster (e.g., Minikube / Kind / k3s) if testing live preview pod deployment

### 1. Clone the Repository

```bash
git clone https://github.com/yashapex/Distributed-Synth.git
cd Distributed-Synth
```

### 2. Start Stateful Infrastructure

`backend/docker-compose.yml` provisions **pgvector**, **MinIO**, and **Apache Kafka** (KRaft):

```bash
cd backend
docker compose up -d
```

> **Note:** `docker-compose.yml` mounts `../init.sql` into Postgres (`/docker-entrypoint-initdb.d/init.sql`). Ensure your Postgres instance initializes the `account_db`, `workspace_db`, and `intelligence_db` databases (see [`backend/k8s/stateful/pgvector.yaml`](backend/k8s/stateful/pgvector.yaml) for the exact SQL schema/user setup) and that MinIO contains the `starter-projects/react-vite-tailwind-daisyui-starter/` template and `projects` bucket.

| Infrastructure Service | Exposed Ports | Default Local Credentials |
| :--- | :--- | :--- |
| **PostgreSQL (`pgvector`)** | `9010 -> 5432` | `user` / `password` |
| **MinIO API / Console** | `9000` / `9001` | `admin` / `minioadmin` |
| **Apache Kafka** | `9092` (internal), `29092` (host) | — |
| **Redis** *(for preview proxy)* | `6379` | — |

### 3. Build & Install `common-library`

All backend microservices depend on `com.distributed-synth:common-library:1.0.0`:

```bash
cd backend/common-library
./mvnw clean install -DskipTests
```

### 4. Start Backend Services (in order)

Each service imports configuration from `config-service` (`http://localhost:8888` by default, overrideable via `CONFIG_SERVER_URL`).

```bash
# 1. Config Server (8888)
cd backend/config-service && ./mvnw spring-boot:run

# 2. Eureka Discovery Service (8761)
cd backend/discovery-service && ./mvnw spring-boot:run

# 3. Core Domain Services
cd backend/account-service && ./mvnw spring-boot:run       # :9050
cd backend/workspace-service && ./mvnw spring-boot:run     # :9020
cd backend/intelligence-service && ./mvnw spring-boot:run  # :9030

# 4. API Gateway (8080)
cd backend/api-gateway && ./mvnw spring-boot:run
```

### 5. Start the Frontend

```bash
cd Frontend
npm install
# Point the frontend to your local API Gateway
VITE_API_URL=http://localhost:8080 npm run dev
```

<details>
<summary><b>Optional: Run the Wildcard Preview Proxy locally</b></summary>

```bash
cd backend/k8s/proxy
npm install
REDIS_URL=redis://localhost:6379 PORT=8085 node index.js
```

</details>

---

## ☸️ Kubernetes Deployment

Production manifests live under [`backend/k8s/`](backend/k8s) and split workloads across two namespaces: `synth-core` (control plane & stateful stores) and `synth-previews` (ephemeral user sandboxes).

### 1. Build Container Images

Backend services use **Jib** (`com.google.cloud.tools:jib-maven-plugin`) configured in each `pom.xml` (default registry prefix `docker.io/yashgupta777/synth-<service>`). Frontend and Proxy ship with `Dockerfile`s:

```bash
# Build a backend service image via Jib
cd backend/workspace-service && ./mvnw compile jib:build

# Build Frontend & Wildcard Proxy images
docker build -t <your-registry>/synth-frontend:latest Frontend/
docker build -t <your-registry>/synth-me-proxy:latest backend/k8s/proxy/
```

### 2. Provision Namespaces, Secrets & ConfigMaps

Apply the namespaces and shared configuration first, and create the `app-secrets` Secret in `synth-core` and `synth-previews` (required by `runner-pool`'s MinIO syncer):

```bash
kubectl apply -f backend/k8s/infra/namespaces.yaml
```

<details>
<summary><b>Required keys in <code>app-secrets</code></b></summary>

| Secret Key | Used By |
| :--- | :--- |
| `JWT_SECRET` | `api-gateway`, `account-service`, `workspace-service`, `intelligence-service` |
| `POSTGRES_PASSWORD` | `pgvector` StatefulSet |
| `ACCOUNT_DB_PASSWORD` | `pgvector` init, `account-service` |
| `WORKSPACE_DB_PASSWORD` | `pgvector` init, `workspace-service` |
| `INTELLIGENCE_DB_PASSWORD` | `pgvector` init, `intelligence-service` |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | `minio`, `workspace-service`, `runner-pool` |
| `AI_API_KEY` | `intelligence-service` |
| `STRIPE_API_SECRET` / `STRIPE_WEBHOOK_SECRET` | `account-service` |
| `GIT_USERNAME` / `GIT_PASSWORD` | `config-service` (`k8s` profile) |

</details>

### 3. Deploy Stateful Stores, Services, Proxy & Policies

```bash
# Stateful infrastructure (pgvector, Redis, MinIO, Kafka)
kubectl apply -f backend/k8s/stateful/

# Core microservices & frontend
kubectl apply -f backend/k8s/services/config-service.yaml
kubectl apply -f backend/k8s/services/

# Ephemeral preview runner pool & wildcard proxy
kubectl apply -f backend/k8s/infra/runner-pool.yaml
kubectl apply -f backend/k8s/proxy/proxy-deployment.yaml

# Ingress & NetworkPolicies
kubectl apply -f backend/k8s/infra/ingress.yaml
kubectl apply -f backend/k8s/infra/core-network-policies.yaml
kubectl apply -f backend/k8s/infra/preview-network-policies.yaml
```

> **RBAC Note:** [`workspace-service.yaml`](backend/k8s/services/workspace-service.yaml) provisions `workspace-service-account` in `synth-core` bound to `preview-manager-role` in `synth-previews`, granting Fabric8 least-privilege permissions (`pods`, `pods/exec`, `pods/log`, `pods/status`) across namespaces.

---

## 📡 API Surface (via API Gateway)

<details>
<summary><b>View Gateway Routes & Endpoints</b></summary>

### Account Service (`/api/v1/account`)
- `POST /auth/signup` — Register user & issue JWT
- `POST /auth/login` — Authenticate user & issue JWT
- `GET /api/me/subscription` — Retrieve active plan, status, and token usage
- `POST /api/payments/checkout` — Create Stripe subscription checkout URL
- `POST /api/payments/portal` — Open Stripe Customer Billing Portal
- `POST /webhooks/payment` — Verified Stripe webhook handler

### Workspace Service (`/api/v1/workspace`)
- `GET /projects` — List accessible projects
- `POST /projects` — Create project & scaffold from MinIO template
- `GET /projects/{id}` / `PATCH /projects/{id}` / `DELETE /projects/{id}` — Manage project metadata
- `POST /projects/{id}/deploy` — Claim a runner pod, sync MinIO files, start Vite, and return preview URL
- `GET /projects/{id}/files` — Fetch project file tree
- `GET /projects/{id}/files/content?path=...` — Fetch file content from MinIO
- `GET /projects/{id}/members` / `POST` / `PATCH /{memberId}` / `DELETE /{memberId}` — RBAC member management

### Intelligence Service (`/api/v1/intelligence`)
- `POST /chat/stream` — Stream AI generation events (`text/event-stream`)
- `GET /chat/projects/{projectId}` — Load full chat message & event history

</details>

---

## 📁 Repository Structure

```text
Distributed-Synth/
├── Frontend/                        # React 18 + TypeScript + Vite + shadcn/ui IDE
│   ├── Dockerfile                   # Multi-stage Node 20 -> NGINX build
│   ├── src/
│   │   ├── components/              # ChatPanel, CodePanel, CodeEditor, PreviewPanel, ShareDialog
│   │   ├── hooks/                   # SSE stream parser & UI hooks
│   │   ├── lib/                     # API client & TypeScript contracts
│   │   └── pages/                   # ProjectsDashboard, ProjectView, Signup, Profile
│   └── package.json
└── backend/
    ├── docker-compose.yml           # Local pgvector, MinIO, and Kafka (KRaft)
    ├── common-library/              # Shared DTOs, enums, Kafka events, JWT & error auto-config
    ├── config-service/              # Spring Cloud Config Server (:8888)
    ├── discovery-service/           # Netflix Eureka Registry (:8761)
    ├── api-gateway/                 # Spring Cloud Gateway WebFlux + JWT filter (:8080)
    ├── account-service/             # Auth, plans, Stripe billing & webhooks (:9050)
    ├── workspace-service/           # Projects, MinIO files, RBAC, K8s runner manager (:9020)
    ├── intelligence-service/        # Spring AI streaming, tools, Saga & usage tracking (:9030)
    └── k8s/
        ├── infra/                   # Namespaces, Ingress, runner-pool, NetworkPolicies
        ├── proxy/                   # Wildcard HTTP/WS preview proxy (Node.js + Redis)
        ├── services/                # K8s Deployments, Services, and cross-NS RBAC
        └── stateful/                # StatefulSets for pgvector, Kafka, MinIO, and Redis
```

---

<div align="center">

Built with ☕ **Java 21**, 🌱 **Spring Boot & Spring AI**, ⚛️ **React**, and ☸️ **Kubernetes**.

</div>
