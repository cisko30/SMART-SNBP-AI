import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { LoginScreen } from "@/components/LoginScreen";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Masuk Portal — SMART SNBP AI SMA NU Kaplongan" },
      {
        name: "description",
        content: "Halaman autentikasi dan masuk portal SMART SNBP AI untuk Admin BK, Wali Kelas, dan Siswa.",
      },
    ],
  }),
  component: HalamanLoginRoute,
});

function HalamanLoginRoute() {
  const { session } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Jika sudah memiliki sesi login aktif, arahkan ke rute default peran
    if (session) {
      if (session.role === "siswa") {
        void navigate({ to: "/nilai" });
      } else {
        void navigate({ to: "/" });
      }
    }
  }, [session, navigate]);

  return <LoginScreen />;
}

