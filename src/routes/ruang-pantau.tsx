// /ruang-pantau — Alias kompatibilitas PRD v3.0 menuju Ruang Pemantauan Terpadu.
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { KontenPemantauan } from "./pemantauan";

export const Route = createFileRoute("/ruang-pantau")({
  validateSearch: (s: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(s).map(([k, v]) => [k, String(v)])) as Record<string, string>,
  component: HalamanRuangPantauAlias,
});

function HalamanRuangPantauAlias() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/ruang-pantau" });
  return (
    <KontenPemantauan
      search={search}
      onReplaceSearch={(next) => navigate({ search: next, replace: true })}
    />
  );
}
