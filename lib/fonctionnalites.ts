// Interrupteurs des fonctionnalites du site (et donc de l'application mobile, qui affiche le site).

// Section Hotels : interrupteur dans Admin > Parametres (colonne parametres_site.hotels_visibles),
// voir components/ReglagesSite.tsx et lib/hotelsVisiblesServeur.ts.

// Paiement en ligne par carte (Stripe, en mode test : non disponible en RDC). Desactive :
// seul « Payer sur place » est propose pour les salles (et les hotels une fois reaffiches).
// A reactiver avec le nouveau moyen de paiement (ex. Equity BCDC Easy e-commerce).
export const PAIEMENT_EN_LIGNE_ACTIF = false;
