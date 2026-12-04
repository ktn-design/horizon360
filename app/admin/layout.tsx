import GardeAdmin from "@/components/GardeAdmin";

// Pages admin toujours generees a la demande : chaque navigation repasse par proxy.ts
// (verification de la session et des droits), rien n'est servi depuis un cache.
export const dynamic = "force-dynamic";

// .espace-admin : l'administration reste toujours claire et lisible, quel que soit le
// theme du site (le theme s'applique aux visiteurs, a la barre de menu et aux boutons).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="espace-admin">
      <GardeAdmin>{children}</GardeAdmin>
    </div>
  );
}
