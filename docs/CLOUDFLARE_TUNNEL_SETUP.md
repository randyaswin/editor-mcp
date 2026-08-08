# Cloudflare Tunnel Setup Guide for Editor MCP

Comprehensive step-by-step guide to create, configure, and operate a **Cloudflare Tunnel (Zero Trust)** to securely expose your MCP Code Agent over a public HTTPS domain without opening inbound router ports.

---

## 📋 Prerequisites
1. Free **Cloudflare account**.
2. Active domain managed by Cloudflare DNS (e.g. `example.com`).

---

## 🚀 Step 1: Create Tunnel in Cloudflare Zero Trust Dashboard

1. Open the [Cloudflare Zero Trust Dashboard](https://one.dash.cloudflare.com/).
2. In the left navigation menu, go to **Networks** ➔ **Tunnels**.
3. Click **Add a tunnel** (or **Create a Tunnel**).
4. Choose **Cloudflared** connector type and click **Next**.
5. Enter a tunnel name (e.g., `editor-mcp-tunnel`), then click **Save tunnel**.

---

## 🔑 Step 2: Retrieve Tunnel Token (`TUNNEL_TOKEN`)

1. After saving the tunnel, the dashboard displays connector installation options.
2. Locate **Install and run a connector** ➔ select the **Docker** tab.
3. You will see a Docker run command containing a long token, for example:
   ```bash
   docker run cloudflare/cloudflared:latest tunnel --no-autoupdate run --token eyJ...
   ```
4. Copy the long token string after `--token` (starting with `eyJ...`). This is your **`TUNNEL_TOKEN`**.

---

## 🌐 Step 3: Configure Public Hostname & Service Routing

1. In the tunnel setup page on the Cloudflare dashboard, click the **Public Hostname** tab.
2. Click **Add a public hostname**.
3. Fill out the configuration form:
   - **Subdomain:** `mcp` (or your preferred subdomain name).
   - **Domain:** Select your domain from the dropdown (e.g., `example.com`).
   - **Path:** Leave empty.
   - **Service Type:** Select `HTTP` (internal docker network communication uses standard HTTP).
   - **URL:** `mcp-server:3000` *(matches the `mcp-server` service name in `docker-compose.yml`!)*
4. Click **Save hostname**.

> 💡 **Your Public Endpoints:**
> - Base URL: `https://mcp.example.com`
> - SSE Endpoint: `https://mcp.example.com/sse`
> - Message Endpoint: `https://mcp.example.com/message`

---

## ⚙️ Step 4: Add Token to `.env` & Launch Docker Compose

1. Copy `.env.example` to `.env` if not already present:
   ```bash
   cp .env.example .env
   ```
2. Set your `TUNNEL_TOKEN` in `.env`:
   ```env
   PORT=3000
   AUTH_TOKEN=super-secret-mcp-bearer-token-12345
   WORKSPACE_ROOT=./workspaces
   DEFAULT_WORKSPACE=default
   WORKSPACE_IMAGE=mcp-workspace:latest
   TUNNEL_TOKEN=eyJ...your_long_token_here...
   ```
3. Build workspace image and start Docker Compose:
   ```bash
   # Build the execution container image
   docker build -f Dockerfile.workspace -t mcp-workspace:latest .

   # Start mcp-server and cloudflared tunnel
   docker compose up -d
   ```

---

## 🔍 Step 5: Test Tunnel Connection & Authentication

Run `curl` tests from an external network:

```bash
# 1. Health Check (No auth -> 200 OK)
curl -i https://mcp.example.com/health

# 2. SSE Endpoint without Token -> 401 Unauthorized
curl -i https://mcp.example.com/sse

# 3. SSE Endpoint with Token -> 200 OK
curl -i -H "Authorization: Bearer super-secret-mcp-bearer-token-12345" https://mcp.example.com/sse
```

---

## 🛡️ Optional: Extra Security via Cloudflare Access (Defense in Depth)

To add 2FA / SSO authentication in front of your domain before requests reach the MCP Server:

1. In Cloudflare Zero Trust Dashboard, navigate to **Access** ➔ **Applications**.
2. Click **Add an application** ➔ select **Self-hosted**.
3. Enter hostname `mcp.example.com`.
4. Create an Access Policy (e.g., allow specific email domains via One-Time PIN or Google Workspace SSO).
5. For programmatic MCP clients, generate **Service Tokens** in Cloudflare Access and include headers `CF-Access-Client-Id` and `CF-Access-Client-Secret`.
