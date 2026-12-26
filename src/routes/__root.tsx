import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { initFirebaseSync } from "../lib/firebase-sync";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error("Root Router Error:", error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  const handleResetSessionAndLogin = () => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("smartsnbp.auth.session.v1");
        window.sessionStorage.clear();
      } catch {
        // ignore
      }
      window.location.href = "/";
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center surface-card p-6 border border-border shadow-md rounded-2xl">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-3">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold tracking-tight text-foreground">
          Terjadi Kendala Memuat Halaman
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Sistem mendeteksi kendala pada sesi aktif atau cache peramban Anda. Anda dapat mencoba memuat ulang atau mereset sesi untuk kembali ke layar login utama.
        </p>
        {Boolean(error) && (
          <details className="mt-3 text-left">
            <summary className="text-[11px] text-muted-foreground cursor-pointer hover:underline">
              Detail Teknis Kesalahan
            </summary>
            <pre className="mt-1 max-h-32 overflow-auto rounded bg-destructive/10 p-2 font-mono text-[10px] text-destructive">
              {error instanceof Error ? `${error.name}: ${error.message}` : String(error)}
            </pre>
          </details>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Muat Ulang Halaman
          </button>
          <button
            onClick={handleResetSessionAndLogin}
            className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
          >
            Masuk ke Layar Login
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-lg border border-transparent px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
          >
            Beranda
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: "SMART SNBP AI — SMA NU Kaplongan" },
      {
        name: "description",
        content:
          "AI Decision Support System monitoring SNBP, SNBT, prestasi akademik, dan karier siswa SMA NU Kaplongan.",
      },
      { name: "author", content: "SMA NU Kaplongan" },
      { property: "og:title", content: "SMART SNBP AI — SMA NU Kaplongan" },
      {
        property: "og:description",
        content: "Monitoring eligible, ranking, dan prediksi peluang PTN dalam satu dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Sora:wght@600;700;800&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/logo-smanu.jpg", type: "image/jpeg" },
      { rel: "apple-touch-icon", href: "/logo-smanu.jpg" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    void initFirebaseSync();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
