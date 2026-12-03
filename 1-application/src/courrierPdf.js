// courrierPdf.js : la mise en page imprimable (PDF) du courrier au néphrologue.
// Page 1 : la lettre (en-tête du cabinet, objet, patient, texte, signature).
// Page 2 : l'annexe clinique (tableau des bilans, stade KDIGO, risque, traitements).
// « @page { margin: 0 } » retire l'adresse et la date que le navigateur ajoute en haut et en bas.

const echappe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COULEURS_KDIGO = ['#2e9e62', '#c9a000', '#e07b22', '#d0443a'];

const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="7" r="3.5" fill="#0F6E56"/><path fill="#0F6E56" transform="translate(3 9) scale(1.4)" d="M9 3C5 3 3 6.5 3 11s2 9 6 9c2.5 0 4-1.5 4-3.5 0-2-1.5-2.5-1.5-4.5S13 9.5 13 7.5C13 5 11.5 3 9 3z"/><path fill="#6C4AB6" transform="translate(45 9) scale(-1.4 1.4)" d="M9 3C5 3 3 6.5 3 11s2 9 6 9c2.5 0 4-1.5 4-3.5 0-2-1.5-2.5-1.5-4.5S13 9.5 13 7.5C13 5 11.5 3 9 3z"/><path d="M20 26c3 4 4 9 4 18M28 26c-3 4-4 9-4 18" stroke="#0F6E56" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;

function entete(dateLettre) {
  return `
  <header>
    <div class="marque">${LOGO}<div><b>Yaqadha</b><span>Cabinet de médecine générale · Tunis</span></div></div>
    <div class="date">Tunis, le ${dateLettre}</div>
  </header>`;
}

const pied = (page, total) => `
  <footer>
    <span>Préparé avec Yaqadha à partir du dossier du patient. Outil d'aide à la décision : il ne remplace pas l'examen clinique.</span>
    <span>${page} / ${total}</span>
  </footer>`;

export function pageCourrier({ corps, annexe, nomPatient, medecin }) {
  const dateLettre = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const paragraphes = corps.split(/\n\s*\n/).map(p => `<p>${echappe(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
  const a = annexe;

  const tableau = a.bilans.length
    ? `<table>
        <thead><tr><th>Date</th><th>Créatinine<small>µmol/L</small></th><th>DFG<small>mL/min/1,73 m²</small></th><th>RAC<small>mg/g</small></th><th>HbA1c<small>%</small></th></tr></thead>
        <tbody>${a.bilans.map(b => `<tr><td>${b.date}</td><td>${b.creatinine ?? '—'}</td><td class="${b.dfg < 60 ? 'bas' : ''}"><b>${b.dfg}</b></td><td class="${b.rac >= 30 ? 'bas' : ''}">${b.rac}</td><td>${b.hba1c ?? '—'}</td></tr>`).join('')}</tbody>
      </table>`
    : '<p class="vide">Aucun bilan rénal enregistré.</p>';

  const cartes = [
    a.stade && `<div class="carte"><small>Stade KDIGO</small><b class="badge" style="background:${COULEURS_KDIGO[a.stade.n]}">${a.stade.code}</b><span>${echappe(a.stade.niveau)}</span></div>`,
    a.pente && `<div class="carte"><small>Baisse du DFG</small><b>${echappe(a.pente.split(' ')[0])}</b><span>mL/min/1,73 m² par an</span></div>`,
    a.tension && `<div class="carte"><small>Tension en auto-mesure</small><b>${echappe(a.tension.split(' ')[0])}</b><span>${echappe(a.tension.split(' ').slice(1).join(' '))}</span></div>`,
    a.risque && `<div class="carte risque"><small>${echappe(a.risque.titre)}</small><div class="valeurs">${a.risque.valeurs.map(([v, q]) => `<div><b>${v}</b><span>${q}</span></div>`).join('')}</div></div>`,
  ].filter(Boolean).join('');

  const traitements = a.traitements.length
    ? `<ul class="traitements">${a.traitements.map(t => `<li>${echappe(t.nom)}${t.ains ? ' <em>AINS</em>' : ''}</li>`).join('')}</ul>`
    : '<p class="vide">Aucun traitement enregistré.</p>';

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Courrier néphrologie · ${echappe(nomPatient)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #e9eeed; }
  body { font: 10.5pt/1.6 Georgia, 'Times New Roman', serif; color: #1b2a30; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; height: 297mm; margin: 0 auto 8mm; padding: 15mm 18mm 22mm; background: #fff; position: relative; overflow: hidden; }
  .page + .page { break-before: page; }
  .sans, header, h1, h2, .objet, .patient, footer, table, .carte, .signature, .traitements { font-family: 'Segoe UI', Helvetica, Arial, sans-serif; }

  header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 5mm; border-bottom: 2px solid #0F6E56; }
  .marque { display: flex; align-items: center; gap: 3mm; }
  .marque svg { width: 11mm; height: 11mm; }
  .marque b { display: block; font-size: 15pt; color: #1E1B2E; letter-spacing: -.01em; }
  .marque span { font-size: 8.5pt; color: #6B6880; }
  .date { font-size: 9.5pt; color: #6B6880; }

  .destinataire { margin: 9mm 0 0 auto; width: 70mm; font-size: 10pt; color: #1b2a30; }
  h1 { margin: 9mm 0 1mm; font-size: 15pt; color: #1E1B2E; letter-spacing: -.01em; }
  .objet { font-size: 9.5pt; color: #6B6880; margin: 0 0 5mm; }
  .patient { display: flex; justify-content: space-between; gap: 6mm; padding: 3.5mm 5mm; border-radius: 2.5mm; background: #E1F5EE; border-left: 1.2mm solid #0F6E56; font-size: 9.5pt; }
  .patient b { color: #1E1B2E; font-size: 11pt; }
  .patient span { color: #33494f; }
  .corps { margin-top: 6mm; }
  .corps p { margin: 0 0 3.6mm; text-align: justify; hyphens: auto; }

  .signature { margin: 9mm 0 0 auto; width: 70mm; font-size: 10pt; }
  .signature b { display: block; color: #1E1B2E; }
  .signature span { color: #6B6880; font-size: 9pt; }
  .cachet { margin-top: 3mm; height: 24mm; border: 1px dashed #a9b9bc; border-radius: 2mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2mm; color: #a9b9bc; font-size: 8pt; }

  h2 { font-size: 11.5pt; color: #1E1B2E; margin: 8mm 0 3mm; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th { text-align: left; font-weight: 600; color: #6B6880; padding: 2mm 2.5mm; border-bottom: 1.5px solid #1E1B2E; font-size: 8.5pt; }
  th small { display: block; font-weight: 400; font-size: 7.5pt; }
  td { padding: 2mm 2.5mm; border-bottom: 1px solid #d5e0df; font-variant-numeric: tabular-nums; }
  tbody tr:nth-child(even) td { background: #f4f8f7; }
  td.bas { color: #c0392b; }

  .cartes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4mm; }
  .carte { border: 1px solid #d5e0df; border-radius: 2.5mm; padding: 3.5mm 4.5mm; display: flex; flex-direction: column; gap: .8mm; }
  .carte small { font-size: 8pt; color: #6B6880; text-transform: none; }
  .carte b { font-size: 17pt; color: #1E1B2E; line-height: 1.15; }
  .carte span { font-size: 8.5pt; color: #6B6880; }
  .carte .badge { align-self: flex-start; color: #fff; font-size: 13pt; padding: .6mm 3mm; border-radius: 1.5mm; }
  .carte.risque { background: #1E1B2E; border-color: #1E1B2E; }
  .carte.risque small, .carte.risque span { color: #a8c4ca; }
  .carte.risque b { color: #ff8a75; }
  .valeurs { display: flex; gap: 8mm; }
  .valeurs div { display: flex; flex-direction: column; }

  .traitements { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 2mm; font-size: 9.5pt; }
  .traitements li { padding: 1.2mm 3mm; border-radius: 1.5mm; background: #eef3f2; }
  .traitements em { font-style: normal; font-size: 7.5pt; font-weight: 700; color: #fff; background: #d0443a; padding: .3mm 1.5mm; border-radius: 1mm; margin-left: 1mm; }
  .vide { color: #6B6880; font-style: italic; }

  footer { position: absolute; left: 18mm; right: 18mm; bottom: 10mm; display: flex; justify-content: space-between; gap: 8mm; padding-top: 3mm; border-top: 1px solid #d5e0df; font-size: 7.5pt; color: #8a9da1; }
  @media print { html, body { background: #fff; } .page { margin: 0; } }
</style></head>
<body>
  <section class="page">
    ${entete(dateLettre)}
    <div class="destinataire">À l'attention de mon confrère<br><b>Service de néphrologie</b></div>
    <h1>Demande d'avis néphrologique</h1>
    <p class="objet">Objet : adressage pour avis et prise en charge néphroprotectrice</p>
    <div class="patient"><span>Patient : <b>${echappe(nomPatient)}</b></span><span>${echappe(a.identite)}</span></div>
    <div class="corps">${paragraphes}</div>
    <div class="signature"><b>${echappe(medecin)}</b><span>Médecin généraliste</span><div class="cachet">Signature et cachet</div></div>
    ${pied(1, 2)}
  </section>

  <section class="page">
    ${entete(dateLettre)}
    <h1>Annexe : données cliniques</h1>
    <p class="objet">Valeurs issues du dossier Yaqadha à la date du courrier</p>
    <div class="patient"><span>Patient : <b>${echappe(nomPatient)}</b></span><span>${echappe(a.identite)}</span></div>
    <h2>Bilans rénaux</h2>
    ${tableau}
    ${cartes ? `<h2>Synthèse</h2><div class="cartes">${cartes}</div>` : ''}
    <h2>Traitements en cours</h2>
    ${traitements}
    ${pied(2, 2)}
  </section>
</body></html>`;
}
