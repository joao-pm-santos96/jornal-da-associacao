import { requireUser } from "@/lib/auth";
import { holds } from "@/lib/offices";
import { listMapPoints } from "@/lib/map";
import { MapBoard } from "./MapBoard";

export default async function ConquestMapPage() {
  const user = await requireUser();
  const [points, president] = await Promise.all([listMapPoints(), holds("presidente", user.id)]);
  const territories = points.filter((p) => p.kind === "territorio").length;
  const fleet = points.filter((p) => p.kind === "viatura" && p.status !== "abatida").length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-4xl font-black sm:text-5xl">🗺️ Mapa de conquista</h1>
        <p className="text-muted">
          A sede, os territórios onde a associação já se expandiu e a frota ao serviço.{" "}
          <strong>{territories} {territories === 1 ? "território" : "territórios"}</strong> ·{" "}
          <strong>{fleet} {fleet === 1 ? "viatura" : "viaturas"}</strong> no ativo.
          {!president && !user.is_admin && " Quem marca novas conquistas é o Presidente."}
        </p>
      </header>
      <MapBoard points={points} canEdit={president || user.is_admin} />
    </div>
  );
}
