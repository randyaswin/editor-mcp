# PLAN.md — MCP Code Agent (Docker + Tunnel)

Rencana implementasi MCP server bergaya code-editor (read/write file, run CLI,
pilih workspace) yang di-deploy pakai Docker dan diekspos ke publik lewat
tunnel, supaya LLM (via skill/connector) bisa coding dari online langsung ke
mesin lokal.

Stack: **TypeScript/Node** (`@modelcontextprotocol/sdk`), **Docker** untuk
isolasi eksekusi, **Cloudflare Tunnel** untuk expose publik.

---

## Arsitektur Ringkas

```
[LLM / Claude via skill]
        │  HTTPS (Streamable HTTP + auth token)
        ▼
[Cloudflare Tunnel] ──(public hostname)
        │
        ▼
[MCP Server container]  ← baca/tulis via bind mount, exec via docker exec
        │
        ▼
[Workspace container]   ← tempat command benar-benar dijalankan (terisolasi)
        │
        ▼
[Bind mount ke folder proyek di host]
```

Poin kunci desain: **MCP server tidak menjalankan `run_command` langsung di
host atau di container-nya sendiri**. Ia mendelegasikan eksekusi ke container
workspace terpisah (via Docker socket atau `docker exec`), supaya kalau LLM
disuruh (atau tertipu prompt injection) menjalankan command jahat, blast
radius-nya terbatas ke container workspace yang bisa di-reset, bukan ke host.

---

## Struktur Proyek

```
mcp-code-agent/
├── docker-compose.yml
├── Dockerfile.server          # image untuk MCP server
├── Dockerfile.workspace       # image dasar untuk container eksekusi
├── .env.example
├── AGENT.md                   # sudah dibuat
├── PLAN.md                    # dokumen ini
├── src/
│   ├── index.ts               # entrypoint HTTP MCP server
│   ├── auth.ts                # verifikasi token
│   ├── workspace-manager.ts   # set_workspace, path validation/sandbox
│   ├── tools/
│   │   ├── fs.ts              # read_file, write_file, list_dir, search_files
│   │   ├── exec.ts            # run_command → delegasi ke container workspace
│   │   └── git.ts             # git_status, git_diff
│   └── docker/
│       └── executor.ts        # wrapper dockerode untuk exec di container workspace
├── workspaces/                 # bind-mount folder proyek user (gitignored)
└── logs/
```

---

## Fase 0 — Requirement & Threat Model (sebelum nulis kode)

- [ ] Tentukan siapa saja yang akan punya token akses (hanya kamu, atau tim).
- [ ] Tentukan 1 folder proyek awal yang akan jadi workspace default untuk
      testing.
- [ ] Tulis daftar ancaman yang mau di-mitigasi:
  - Token bocor → orang asing dapat RCE
  - Prompt injection dari konten file/command output → LLM dipancing
    menjalankan command destruktif
  - Path traversal keluar dari workspace
  - Container workspace dipakai buat pivot ke jaringan lain
- [ ] Putuskan level isolasi: cukup Docker container biasa, atau perlu
      gVisor/Firecracker untuk isolasi lebih kuat (untuk mulai, container
      Docker + resource limit + no network sudah cukup baik).

## Fase 1 — Skeleton MCP Server (stdio dulu, lokal)

- [ ] Init project Node/TS, install `@modelcontextprotocol/sdk`, `zod`.
- [ ] Implement server MCP minimal dengan transport **stdio**, satu tool
      dummy (`ping`), test pakai MCP Inspector (`npx @modelcontextprotocol/inspector`).
- [ ] Pastikan alur dasar jalan sebelum menambah kompleksitas HTTP/Docker.

## Fase 2 — Tools Filesystem & Workspace

- [ ] `set_workspace(path)`: validasi path ada di whitelist root yang
      diizinkan (bukan sembarang path host), simpan sebagai state sesi.
- [ ] `list_dir`, `read_file`: implementasi + path normalization yang
      menolak `..` dan symlink keluar root workspace.
- [ ] `write_file`: dukung mode `create` / `overwrite` / `append`; tolak
      overwrite kalau path di luar workspace.
- [ ] `search_files`: grep sederhana dalam batas workspace, batasi jumlah
      hasil & ukuran file yang di-scan (hindari DoS baca file raksasa).
- [ ] Unit test khusus untuk path traversal (`../../etc/passwd`, symlink
      trick, absolute path) — ini bagian paling penting untuk dites serius.

## Fase 3 — Eksekusi Command Terisolasi (Docker-in-Docker atau sibling container)

- [ ] Buat `Dockerfile.workspace`: image dasar berisi tool umum (git, node,
      python, dsb sesuai kebutuhan proyek kamu).
- [ ] Pakai `dockerode` di MCP server untuk:
  - start container workspace per sesi (atau reuse satu container long-lived
    kalau mau lebih ringan),
  - bind-mount folder workspace host ke `/workspace` di container,
  - jalankan `run_command` via `docker exec`, capture stdout/stderr, timeout.
- [ ] Batasi container workspace: `--memory`, `--cpus`, `--pids-limit`,
      `--network=none` secara default (buka network hanya kalau memang perlu
      untuk task, mis. `npm install`).
- [ ] `run_command` mengembalikan exit code + stdout/stderr terpisah supaya
      LLM bisa membedakan sukses/gagal dengan jelas.

## Fase 4 — Auth & HTTP Transport

- [ ] Ganti/ tambah transport ke **Streamable HTTP** (bukan SSE lama).
- [ ] Middleware auth: token statis di header (`Authorization: Bearer ...`)
      minimal untuk mulai; upgrade ke token per-user/rotasi kalau dipakai
      lebih dari sendiri.
- [ ] Rate limiting dasar (mis. `express-rate-limit`) untuk cegah abuse kalau
      token bocor.
- [ ] Logging semua tool call (tool, argumen ringkas, timestamp, hasil
      sukses/gagal) ke file/`logs/` — penting untuk audit trail.

## Fase 5 — Docker Compose & Deployment Lokal

- [ ] `docker-compose.yml` menjalankan:
  - service `mcp-server` (image dari `Dockerfile.server`)
  - mount `docker.sock` ke `mcp-server` (read-only kalau memungkinkan, atau
    lewat proxy socket seperti `tecnativa/docker-socket-proxy` supaya
    aksesnya dibatasi hanya ke operasi container workspace, bukan seluruh
    Docker API)
  - volume workspace di-mount ke path yang dikontrol
- [ ] `.env` untuk: `AUTH_TOKEN`, `WORKSPACE_ROOT`, `WORKSPACE_IMAGE`,
      `MAX_EXEC_TIMEOUT`.
- [ ] Jalankan `docker compose up`, test semua tool via MCP Inspector dengan
      transport HTTP lokal (`http://localhost:PORT`) dulu sebelum expose.

## Fase 6 — Tunnel (Expose ke Publik)

- [ ] Setup **Cloudflare Tunnel** (`cloudflared`):
  - buat tunnel, arahkan hostname (mis. `mcp.namadomain.com`) ke
    `http://mcp-server:PORT` di dalam Compose network.
  - jalankan `cloudflared` sebagai service tambahan di `docker-compose.yml`
    supaya start otomatis bareng server.
- [ ] Pastikan Cloudflare Access / Zero Trust policy dipasang di depan
      hostname ini kalau mau lapisan auth tambahan di luar token MCP sendiri
      (defense in depth — jangan andalkan token saja).
- [ ] Test akses dari luar jaringan lokal (mis. dari HP pakai data seluler)
      untuk pastikan tunnel benar-benar publik dan responsif.

## Fase 7 — Registrasi sebagai Skill/Connector di LLM

- [ ] Daftarkan URL tunnel + auth token sebagai MCP connector di sisi LLM
      (Claude atau lainnya).
- [ ] Uji end-to-end: minta LLM `set_workspace`, baca file, edit kecil,
      jalankan test — verifikasi semua lewat log di `logs/`.
- [ ] Review `AGENT.md` bareng hasil uji nyata — sesuaikan aturan kalau di
      praktiknya LLM butuh instruksi lebih spesifik.

## Fase 8 — Hardening & Operasional Jangka Panjang

- [ ] Token rotation policy (ganti token secara berkala, cara revoke cepat
      kalau bocor).
- [ ] Auto-cleanup container workspace yang idle lama.
- [ ] Backup/snapshot folder workspace sebelum sesi berisiko (mis. `git
      stash` otomatis atau commit checkpoint sebelum LLM mulai edit besar).
- [ ] Alerting sederhana (mis. notifikasi kalau ada `run_command` gagal
      berkali-kali beruntun, atau command mencurigakan seperti `curl | sh`).
- [ ] Dokumentasikan cara mematikan akses total dengan cepat (stop
      `cloudflared`, revoke token) — punya "tombol darurat" yang jelas.

---

## Urutan Prioritas Kalau Waktu Terbatas

Kalau mau MVP cepat untuk pemakaian pribadi (bukan multi-user publik):

1. Fase 1–2 (skeleton + fs tools) — bisa dites lokal via stdio dulu.
2. Fase 3 versi sederhana: `run_command` langsung di container `mcp-server`
   sendiri dengan `--network=none` opsional, **tunda** dulu arsitektur
   sibling-container kalau terasa berat — tapi catat ini sebagai utang teknis
   yang harus dibayar sebelum dipakai lebih serius, karena tanpa isolasi
   terpisah, container MCP server = pintu langsung ke host mount.
3. Fase 4 (auth token minimal) — **wajib** sebelum Fase 6, jangan pernah
   tunnel tanpa auth.
4. Fase 6 (tunnel) — baru expose setelah auth ada.
5. Fase 5 & 8 disempurnakan belakangan setelah pemakaian nyata kelihatan
   pola pemakaiannya.

---

## Yang Perlu Diputuskan Sebelum Mulai Coding

- Nama/domain untuk tunnel (perlu domain yang dikelola di Cloudflare).
- Apakah `run_command` boleh akses internet (npm install, dsb) atau
  full-offline sandbox.
- Satu container workspace shared, atau container baru per sesi percakapan.
- Apakah perlu multi-workspace (banyak proyek) atau cukup satu folder tetap
  untuk sekarang.
