# LakeeShop ERP

A modern Enterprise Resource Planning (ERP) platform built with Next.js 15, React 19, TypeScript, and Tailwind CSS.

---

## 🚀 Quick Start & Run Commands

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Local Development Server
Starts the Next.js development server on **port 4028** pointing to the **Development API (`https://v2.lakeetech.com`)**:
```bash
npm run dev
```
> Open [http://localhost:4028](http://localhost:4028) in your browser.

---

## 📦 Build Commands

### A. Build for Development Server (`v2.lakeetech.com`)
Compiles an optimized production build pre-configured for the **Development Environment**:
```bash
npm run build:dev
```
* **Target Backend**: `https://v2.lakeetech.com`
* **Config Loaded**: `.env.development`

---

### B. Build for Production Server (`newv2.lakeetech.com`)
Compiles an optimized production build configured for the **Production Environment**:
```bash
npm run build
# OR
npm run build:prod
```
* **Target Backend**: `https://newv2.lakeetech.com`
* **Config Loaded**: `.env.production`

---

### C. Run Production Server (After Build)
To serve the compiled application locally or on your server:
```bash
npm run serve
```

---

## 🛠️ All Available Scripts

| Command | Description | Target Environment |
| :--- | :--- | :--- |
| `npm run dev` | Starts development server on port `4028` | Development (`v2.lakeetech.com`) |
| `npm run build:dev` | Compiles optimized build for dev server | Development (`v2.lakeetech.com`) |
| `npm run build` | Compiles optimized build for production | Production (`newv2.lakeetech.com`) |
| `npm run build:prod` | Explicit alias for production build | Production (`newv2.lakeetech.com`) |
| `npm run serve` | Starts production server after build (`next start`) | Active Build |
| `npm run lint` | Runs ESLint to check code quality | All |
| `npm run lint:fix` | Runs ESLint and automatically fixes issues | All |
| `npm run format` | Formats codebase using Prettier | All |
| `npm run type-check` | Runs TypeScript compilation check (`tsc --noEmit`) | All |

---

## 🌐 Environment Files

The application automatically selects the appropriate API backend via environment variables:

* **`.env.development`** (Development / Staging):
  ```ini
  API_BASE_URL=https://v2.lakeetech.com
  NEXT_PUBLIC_API_URL=https://v2.lakeetech.com
  NEXT_PUBLIC_SITE_URL=https://v2.lakee1508operation.com/
  ```

* **`.env.production`** (Production):
  ```ini
  API_BASE_URL=https://newv2.lakeetech.com
  NEXT_PUBLIC_API_URL=https://newv2.lakeetech.com
  NEXT_PUBLIC_SITE_URL=https://newv2.lakeetech.com/
  ```

* **`next.config.mjs`** handles the `/api/proxy/:path*` rewrite dynamically to avoid CORS issues in both environments.

---

## 📁 Key Directories

```
lakeeshop/
├── public/                     # Static assets, logos, and icons
├── scripts/                    # Environment build scripts (build.mjs)
├── src/
│   ├── app/                    # Next.js App Router (pages & screens)
│   │   ├── admin/              # ERP Admin module routes
│   │   │   ├── orders/         # Orders, Reports, Reship, Pre-Orders
│   │   │   ├── products/       # Products, Catalogs, Sharing
│   │   │   ├── courier/        # Logistics, Partners, Manifests, Actuals
│   │   │   ├── pricing/        # Cost Price, Courier Price, Sales Prices
│   │   │   └── stock/          # Inventory, GRN, Stocktaking
│   ├── components/             # Reusable UI components
│   ├── constants/              # Navigation, Menu Data (menuData.ts)
│   ├── hooks/                  # Custom React hooks (SSE streaming, etc.)
│   ├── lib/                    # Axios instance & HTTP clients
│   ├── redux/                  # State management store & slices
│   ├── services/               # API service layer (pricing, orders, etc.)
│   └── types/                  # TypeScript interfaces & DTOs
├── .env.development           # Dev environment variables
├── .env.production            # Prod environment variables
├── next.config.mjs             # Next.js & API proxy configuration
└── package.json                # Dependencies and npm scripts
```
