import PDFDocument from "pdfkit";

// Confirmation de reservation envoyee au client (PDF joint a l'email).
// Document bilingue FR/EN : on ne connait pas toujours la langue du client.

export interface LigneInfo {
  label: string;
  labelEn: string;
  valeur: string;
}

export interface DonneesPdfConfirmation {
  numeroConfirmation: string;
  nomClient: string;
  emailClient: string;
  telephoneClient: string;
  nomBien: string;
  typeBien: "hotel" | "salle";
  nomChambre?: string;
  typeLit?: string;
  capaciteChambre?: number;
  estSuite?: boolean;
  commodites: string[];
  dateReservation: Date;
  // Arrivee / depart, date et creneau... deja mis en forme.
  sejour: LigneInfo[];
  montant: number;
  extras?: { nom: string; quantite: number; total: number }[];
  nombrePersonnes?: number;
  payeEnLigne: boolean;
  logoBuffer?: Buffer;
}

// Couleurs du logo Horizon 360 : bleu marine et turquoise.
const MARINE = "#0b2447";
const TURQUOISE = "#0ea5c6";
const TEXTE = "#0f172a";
const GRIS = "#64748b";
const GRIS_CLAIR = "#e2e8f0";
const FOND = "#f8fafc";
const VERT = "#047857";
// Encre du cachet : un seul ton, comme un vrai tampon.
const ENCRE = "#1d3f8f";

const LARGEUR_PAGE = 595.28;
const MARGE = 45;
const LARGEUR_UTILE = LARGEUR_PAGE - 2 * MARGE;

function prix(n: number): string {
  return n.toLocaleString("fr-CA", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " $";
}

function dateLongue(d: Date): string {
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

// Etoile a 5 branches.
function etoile(doc: PDFKit.PDFDocument, cx: number, cy: number, r: number, angle = 0) {
  const points: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const rayon = i % 2 === 0 ? r : r * 0.42;
    const a = angle - Math.PI / 2 + (i * Math.PI) / 5;
    points.push([cx + rayon * Math.cos(a), cy + rayon * Math.sin(a)]);
  }
  doc.polygon(...points).fill();
}

// Texte dispose le long d'un cercle. haut = lu de gauche a droite sur le haut du cercle,
// sinon sur le bas (lettres a l'endroit).
function texteCirculaire(doc: PDFKit.PDFDocument, texte: string, cx: number, cy: number, r: number, haut: boolean, taille: number, espacement = 1.5) {
  doc.fontSize(taille);
  const largeurs = [...texte].map((c) => doc.widthOfString(c) + espacement);
  const total = largeurs.reduce((s, l) => s + l, 0) - espacement;
  const angleTotal = total / r;
  // Angle (radians, 0 = droite, sens horaire car l'axe y descend) du debut du texte.
  let a = haut ? -Math.PI / 2 - angleTotal / 2 : Math.PI / 2 + angleTotal / 2;
  [...texte].forEach((c, i) => {
    const demi = (largeurs[i] - espacement) / 2;
    const milieu = a + ((haut ? 1 : -1) * demi) / r;
    const x = cx + r * Math.cos(milieu);
    const y = cy + r * Math.sin(milieu);
    const rotation = (milieu * 180) / Math.PI + (haut ? 90 : -90);
    doc.save();
    doc.translate(x, y).rotate(rotation);
    // Ligne de base sur le cercle (haut) ; en bas, le haut des lettres touche le cercle.
    doc.text(c, -demi, haut ? -taille * 0.72 : -taille * 0.05, { lineBreak: false });
    doc.restore();
    a += ((haut ? 1 : -1) * largeurs[i]) / r;
  });
}

// Petit generateur pseudo-aleatoire (meme rendu a chaque fois pour un numero donne).
function aleatoire(graine: string) {
  let h = 2166136261;
  for (const c of graine) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// Cachet officiel Horizon 360 : couronne d'etoiles, double cercle, texte circulaire,
// embleme (immeubles et maison du logo), bandeau « CONFIRMÉ » avec la date.
function dessinerCachet(doc: PDFKit.PDFDocument, cx: number, cy: number, date: Date, numero: string) {
  const R = 66;
  doc.save();
  doc.rotate(-12, { origin: [cx, cy] });
  doc.scale(0.86, 0.86, { origin: [cx, cy] });
  doc.fillColor(ENCRE).strokeColor(ENCRE).fillOpacity(0.88).strokeOpacity(0.88);

  // Couronne d'etoiles (comme le logo Revival)
  const nbEtoiles = 30;
  for (let i = 0; i < nbEtoiles; i++) {
    const a = (i * 2 * Math.PI) / nbEtoiles;
    etoile(doc, cx + (R + 9) * Math.cos(a), cy + (R + 9) * Math.sin(a), 3.6, a + Math.PI / 2);
  }

  // Cercles
  doc.lineWidth(2.6).circle(cx, cy, R).stroke();
  doc.lineWidth(0.8).circle(cx, cy, R - 4.5).stroke();
  doc.lineWidth(0.8).circle(cx, cy, R - 24).stroke();

  // Texte circulaire : nom en haut, numero de confirmation en bas
  doc.font("Helvetica-Bold");
  texteCirculaire(doc, "HORIZON 360", cx, cy, R - 19, true, 12, 2.4);
  texteCirculaire(doc, "N° " + numero, cx, cy, R - 18.5, false, 6.8, 1.1);

  // Embleme : deux immeubles et le toit de la maison (logo simplifie)
  const ex = cx;
  const ey = cy - 19;
  doc.lineWidth(1.3).lineJoin("miter");
  doc.moveTo(ex - 11, ey + 9).lineTo(ex - 11, ey - 11).lineTo(ex - 3.5, ey - 14).lineTo(ex - 3.5, ey + 2.5).stroke();
  doc.moveTo(ex - 7.5, ey - 9).lineTo(ex - 7.5, ey + 4).stroke();
  doc.moveTo(ex + 3.5, ey + 9).lineTo(ex + 3.5, ey - 4).lineTo(ex + 11, ey + 1).lineTo(ex + 11, ey + 9).stroke();
  doc.moveTo(ex - 11, ey + 9).lineTo(ex - 1, ey + 0.5).lineTo(ex + 8.5, ey + 9).stroke();
  doc.rect(ex - 2.8, ey + 5, 3.6, 3.6).fill();

  // Bandeau « CONFIRMÉ » qui traverse le cachet (fond blanc pour masquer les cercles)
  const lb = 2 * R - 6;
  const hb = 21;
  const yb = cy - 3;
  doc.save().fillOpacity(1).rect(cx - lb / 2, yb, lb, hb).fill("#ffffff").restore();
  doc.fillColor(ENCRE).fillOpacity(0.88);
  doc.lineWidth(1.6).rect(cx - lb / 2, yb, lb, hb).stroke();
  doc.lineWidth(0.6).rect(cx - lb / 2 + 2.5, yb + 2.5, lb - 5, hb - 5).stroke();
  etoile(doc, cx - lb / 2 + 11, yb + hb / 2, 3.4);
  etoile(doc, cx + lb / 2 - 11, yb + hb / 2, 3.4);
  doc.font("Helvetica-Bold").fontSize(12.5);
  doc.text("CONFIRMÉ", cx - lb / 2, yb + 5, { width: lb, align: "center", characterSpacing: 2.6, lineBreak: false });

  // Date
  doc.font("Helvetica-Bold").fontSize(8);
  doc.text(date.toLocaleDateString("fr-CA"), cx - 35, cy + 23, { width: 70, align: "center", lineBreak: false });

  // Grain de l'encre : petits manques blancs, comme un tampon reel
  const hasard = aleatoire(numero);
  doc.fillColor("#ffffff").fillOpacity(0.6);
  for (let i = 0; i < 120; i++) {
    const a = hasard() * 2 * Math.PI;
    const d = Math.sqrt(hasard()) * (R + 13);
    doc.circle(cx + d * Math.cos(a), cy + d * Math.sin(a), 0.2 + hasard() * 0.45).fill();
  }
  doc.restore();
}

// Encadre gris avec un titre et des lignes « label / valeur ». Renvoie sa hauteur.
function encadre(doc: PDFKit.PDFDocument, x: number, y: number, largeur: number, titre: string, titreEn: string, lignes: LigneInfo[], dessiner = true, hauteurMin = 0): number {
  const interieur = largeur - 28;
  let h = 40;
  doc.font("Helvetica-Bold").fontSize(10);
  const hauteurs = lignes.map((l) => {
    doc.font("Helvetica-Bold").fontSize(10);
    return 12 + doc.heightOfString(l.valeur || "-", { width: interieur }) + 8;
  });
  h = Math.max(h + hauteurs.reduce((s, v) => s + v, 0) + 4, hauteurMin);
  if (!dessiner) return h;

  doc.save();
  doc.roundedRect(x, y, largeur, h, 8).fillColor(FOND).fill();
  doc.roundedRect(x, y, largeur, h, 8).lineWidth(0.8).strokeColor(GRIS_CLAIR).stroke();
  doc.rect(x, y + 10, 3, 18).fillColor(TURQUOISE).fill();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(MARINE).text(titre.toUpperCase(), x + 14, y + 12, { characterSpacing: 0.8, continued: true });
  doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text("  ·  " + titreEn, { characterSpacing: 0 });

  let ly = y + 38;
  lignes.forEach((l, i) => {
    doc.font("Helvetica").fontSize(7.5).fillColor(GRIS).text(l.label.toUpperCase() + "  /  " + l.labelEn, x + 14, ly, { width: interieur, characterSpacing: 0.3 });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(TEXTE).text(l.valeur || "-", x + 14, ly + 11, { width: interieur });
    ly += hauteurs[i];
  });
  return h;
}

export async function genererPdfConfirmation(d: DonneesPdfConfirmation): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      info: { Title: "Confirmation de réservation N° " + d.numeroConfirmation, Author: "Horizon 360", Subject: d.nomBien },
    });
    const morceaux: Buffer[] = [];
    doc.on("data", (c) => morceaux.push(c));
    doc.on("end", () => resolve(Buffer.concat(morceaux)));
    doc.on("error", reject);

    // ------------------------------ En-tete ------------------------------
    doc.rect(0, 0, LARGEUR_PAGE, 118).fill(MARINE);
    doc.rect(0, 118, LARGEUR_PAGE, 4).fill(TURQUOISE);

    doc.roundedRect(MARGE, 26, 66, 66, 10).fill("#ffffff");
    if (d.logoBuffer) {
      try {
        doc.image(d.logoBuffer, MARGE + 5, 31, { fit: [56, 56], align: "center", valign: "center" });
      } catch {
        // logo illisible : on continue sans
      }
    }
    doc.font("Helvetica-Bold").fontSize(24).fillColor("#ffffff").text("HORIZON 360", MARGE + 82, 34, { characterSpacing: 1.5, lineBreak: false });
    doc.font("Helvetica").fontSize(9).fillColor("#a5e9f7").text("Visites virtuelles immersives  ·  Immersive virtual tours", MARGE + 83, 64, { lineBreak: false });
    doc.fontSize(9).fillColor("#cbd5e1").text("www.hrz360.com", MARGE + 83, 78, { lineBreak: false });

    const xd = LARGEUR_PAGE - MARGE - 210;
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#ffffff").text("CONFIRMATION DE RÉSERVATION", xd, 32, { width: 210, align: "right", characterSpacing: 0.6 });
    doc.font("Helvetica").fontSize(8.5).fillColor("#a5e9f7").text("Booking confirmation", xd, 47, { width: 210, align: "right" });
    doc.font("Helvetica").fontSize(8).fillColor("#cbd5e1").text("N° / No.", xd, 66, { width: 210, align: "right" });
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#ffffff").text(d.numeroConfirmation, xd, 76, { width: 210, align: "right" });
    doc.font("Helvetica").fontSize(8).fillColor("#cbd5e1").text("Émis le / Issued on  " + dateLongue(d.dateReservation), xd, 95, { width: 210, align: "right" });

    // ------------------------------ Statut ------------------------------
    let y = 142;
    doc.roundedRect(MARGE, y, 238, 24, 12).fill("#ecfdf5");
    doc.roundedRect(MARGE, y, 238, 24, 12).lineWidth(0.8).strokeColor("#a7f3d0").stroke();
    doc.circle(MARGE + 14, y + 12, 6).fill(VERT);
    doc.save().lineWidth(1.4).strokeColor("#ffffff").moveTo(MARGE + 11, y + 12).lineTo(MARGE + 13.5, y + 14.5).lineTo(MARGE + 17.5, y + 9.5).stroke().restore();
    doc.font("Helvetica-Bold").fontSize(9).fillColor(VERT).text("RÉSERVATION CONFIRMÉE  ·  CONFIRMED", MARGE + 27, y + 8, { lineBreak: false });

    const paiement = d.payeEnLigne ? "Payée en ligne  ·  Paid online" : "À régler sur place  ·  Pay on site";
    doc.font("Helvetica").fontSize(9).fillColor(GRIS).text(paiement, LARGEUR_PAGE - MARGE - 240, y + 8, { width: 240, align: "right" });

    doc.font("Helvetica").fontSize(10.5).fillColor(TEXTE).text(
      "Bonjour " + d.nomClient + ", votre réservation est confirmée. Présentez ce document (imprimé ou sur votre téléphone) à votre arrivée.",
      MARGE,
      y + 38,
      { width: LARGEUR_UTILE }
    );
    doc.font("Helvetica-Oblique").fontSize(8.5).fillColor(GRIS).text("Your booking is confirmed. Please show this document (printed or on your phone) on arrival.", MARGE, doc.y + 2, { width: LARGEUR_UTILE });

    // ------------------------------ Encadres ------------------------------
    y = doc.y + 16;
    const espace = 14;
    const demi = (LARGEUR_UTILE - espace) / 2;
    const client: LigneInfo[] = [
      { label: "Nom", labelEn: "Name", valeur: d.nomClient },
      { label: "Email", labelEn: "Email", valeur: d.emailClient },
      { label: "Téléphone", labelEn: "Phone", valeur: d.telephoneClient },
    ];
    if (d.nombrePersonnes) client.push({ label: "Personnes", labelEn: "Guests", valeur: String(d.nombrePersonnes) });

    const bien: LigneInfo[] = [{ label: d.typeBien === "hotel" ? "Établissement" : "Salle", labelEn: d.typeBien === "hotel" ? "Property" : "Venue", valeur: d.nomBien }];
    if (d.nomChambre) {
      const details = [d.typeLit, d.capaciteChambre ? d.capaciteChambre + " pers." : "", d.estSuite ? "Suite" : ""].filter(Boolean).join("  ·  ");
      bien.push({ label: "Chambre", labelEn: "Room", valeur: d.nomChambre + (details ? "  (" + details + ")" : "") });
    }
    if (d.commodites.length > 0) bien.push({ label: "Inclus", labelEn: "Included", valeur: d.commodites.join("  ·  ") });

    const h1 = Math.max(encadre(doc, 0, 0, demi, "Client", "Guest", client, false), encadre(doc, 0, 0, demi, "Bien réservé", "Booked property", bien, false));
    // Les deux encadres ont la meme hauteur.
    encadre(doc, MARGE, y, demi, "Client", "Guest", client, true, h1);
    encadre(doc, MARGE + demi + espace, y, demi, "Bien réservé", "Booked property", bien, true, h1);
    y += h1 + 14;

    // Sejour : cases cote a cote
    const nb = Math.max(1, d.sejour.length);
    const lc = (LARGEUR_UTILE - (nb - 1) * 10) / nb;
    d.sejour.forEach((s, i) => {
      const x = MARGE + i * (lc + 10);
      doc.roundedRect(x, y, lc, 50, 8).lineWidth(1).strokeColor(MARINE).stroke();
      doc.font("Helvetica").fontSize(7.5).fillColor(GRIS).text(s.label.toUpperCase() + "  /  " + s.labelEn, x + 12, y + 10, { width: lc - 24, characterSpacing: 0.3 });
      doc.font("Helvetica-Bold").fontSize(11.5).fillColor(MARINE).text(s.valeur, x + 12, y + 24, { width: lc - 24, lineBreak: false, ellipsis: true });
    });
    y += 50 + 22;

    // ------------------------------ Tableau des prix ------------------------------
    const colQte = MARGE + LARGEUR_UTILE - 190;
    const colMontant = MARGE + LARGEUR_UTILE - 110;
    doc.rect(MARGE, y, LARGEUR_UTILE, 24).fill(MARINE);
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
    doc.text("DESCRIPTION", MARGE + 12, y + 8, { characterSpacing: 0.6, lineBreak: false });
    doc.text("QTÉ / QTY", colQte, y + 8, { width: 70, align: "center", lineBreak: false });
    doc.text("MONTANT / AMOUNT", colMontant, y + 8, { width: 98, align: "right", lineBreak: false });
    y += 24;

    const extras = d.extras || [];
    const totalExtras = extras.reduce((s, e) => s + e.total, 0);
    const base = Math.max(0, d.montant - totalExtras);
    const lignes = [
      { nom: (d.typeBien === "hotel" ? "Hébergement — " : "Location de salle — ") + d.nomBien + (d.nomChambre ? ", " + d.nomChambre : ""), quantite: 1, total: base },
      ...extras,
    ];
    lignes.forEach((l, i) => {
      doc.font("Helvetica").fontSize(10);
      const hl = Math.max(26, doc.heightOfString(l.nom, { width: colQte - MARGE - 24 }) + 14);
      if (i % 2 === 1) doc.rect(MARGE, y, LARGEUR_UTILE, hl).fill(FOND);
      doc.fillColor(TEXTE).text(l.nom, MARGE + 12, y + 8, { width: colQte - MARGE - 24 });
      doc.text(String(l.quantite), colQte, y + 8, { width: 70, align: "center", lineBreak: false });
      doc.font("Helvetica-Bold").text(prix(l.total), colMontant, y + 8, { width: 98, align: "right", lineBreak: false });
      y += hl;
      doc.moveTo(MARGE, y).lineTo(MARGE + LARGEUR_UTILE, y).lineWidth(0.6).strokeColor(GRIS_CLAIR).stroke();
    });

    // Total
    y += 10;
    const lt = 250;
    doc.roundedRect(MARGE + LARGEUR_UTILE - lt, y, lt, 40, 8).fill(MARINE);
    doc.font("Helvetica").fontSize(8).fillColor("#a5e9f7").text("TOTAL", MARGE + LARGEUR_UTILE - lt + 14, y + 9, { characterSpacing: 1, lineBreak: false });
    doc.fontSize(7.5).fillColor("#cbd5e1").text(d.payeEnLigne ? "Payé en ligne / Paid online" : "À régler sur place / Pay on site", MARGE + LARGEUR_UTILE - lt + 14, y + 23, { lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(17).fillColor("#ffffff").text(prix(d.montant), MARGE + LARGEUR_UTILE - lt, y + 12, { width: lt - 14, align: "right", lineBreak: false });
    y += 40;

    // ------------------------------ Signature et cachet ------------------------------
    const ySig = Math.max(y + 50, 668);
    doc.font("Helvetica").fontSize(8).fillColor(GRIS).text("Pour Horizon 360  /  For Horizon 360", MARGE, ySig, { lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(MARINE).text("Service des réservations", MARGE, ySig + 13, { lineBreak: false });
    doc.font("Helvetica-Oblique").fontSize(8).fillColor(GRIS).text("Reservations department", MARGE, ySig + 28, { lineBreak: false });
    doc.moveTo(MARGE, ySig + 70).lineTo(MARGE + 200, ySig + 70).lineWidth(0.6).strokeColor("#94a3b8").stroke();
    doc.font("Helvetica").fontSize(7.5).fillColor(GRIS).text("Document confirmé électroniquement, valable sans signature manuscrite.", MARGE, ySig + 75, { width: 230 });
    doc.text("Electronically confirmed, valid without handwritten signature.", MARGE, doc.y + 1, { width: 230 });

    // Cachet entre le total et le pied de page (rayon total ~68 pt avec les etoiles).
    const yCachet = Math.min(Math.max(y + 76, ySig + 38), 728);
    dessinerCachet(doc, LARGEUR_PAGE - MARGE - 90, yCachet, d.dateReservation, d.numeroConfirmation);

    // ------------------------------ Pied de page ------------------------------
    doc.rect(0, 806, LARGEUR_PAGE, 36).fill(MARINE);
    doc.rect(0, 802, LARGEUR_PAGE, 4).fill(TURQUOISE);
    doc.font("Helvetica").fontSize(8).fillColor("#e2e8f0").text(
      "Horizon 360  ·  www.hrz360.com  ·  Visites virtuelles immersives de maisons, hôtels et salles",
      MARGE,
      819,
      { width: LARGEUR_UTILE, align: "center", lineBreak: false }
    );

    doc.end();
  });
}
