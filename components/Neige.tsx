// Flocons de neige du theme Noel (decoratifs : jamais devant un clic, coupes si
// l'appareil demande moins d'animations). Positions calculees a partir de l'index :
// identiques cote serveur et navigateur.
export default function Neige({ nombre = 32 }: { nombre?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: nombre }, (_, i) => {
        const gauche = (i * 37) % 100;
        const taille = 0.6 + ((i * 13) % 10) / 10;
        const duree = 9 + ((i * 7) % 12);
        const delai = -((i * 11) % 20);
        return (
          <span
            key={i}
            className="flocon"
            style={{ left: gauche + "vw", fontSize: taille + "rem", animationDuration: duree + "s", animationDelay: delai + "s", opacity: 0.5 + ((i * 3) % 5) / 10 }}
          >
            ❄
          </span>
        );
      })}
    </div>
  );
}
