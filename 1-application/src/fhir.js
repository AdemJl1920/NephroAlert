// fhir.js : export du dossier au format HL7 FHIR R4 (le standard d'échange des dossiers médicaux).
// Un « Bundle » regroupe des ressources : le patient, ses pathologies, ses analyses (codées LOINC),
// ses traitements et l'estimation de risque. N'importe quel logiciel compatible FHIR peut le relire.

const LOINC = 'http://loinc.org';
const SNOMED = 'http://snomed.info/sct';
const UCUM = 'http://unitsofmeasure.org';

const code = (systeme, valeur, libelle) => ({ coding: [{ system: systeme, code: valeur, display: libelle }], text: libelle });
const quantite = (valeur, unite, codeUcum) => ({ value: Number(valeur), unit: unite, system: UCUM, code: codeUcum });

function observation(id, patientRef, date, codeLoinc, libelle, valeur) {
  return {
    resourceType: 'Observation', id, status: 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
    code: code(LOINC, codeLoinc, libelle),
    subject: { reference: patientRef },
    effectiveDateTime: date,
    valueQuantity: valeur,
  };
}

export function bundleFhir(patient) {
  const ref = `Patient/${patient.id}`;
  const entrees = [];
  const ajouter = ressource => entrees.push({ fullUrl: `urn:uuid:${ressource.id}`, resource: ressource });

  ajouter({
    resourceType: 'Patient', id: patient.id,
    name: [{ text: patient.nom }],
    gender: patient.sexe === 'H' ? 'male' : 'female',
    extension: [{ url: 'https://nephroalert.vercel.app/fhir/age', valueInteger: patient.age }],
  });
  if (patient.diabete) ajouter({ resourceType: 'Condition', id: `${patient.id}-diabete`, subject: { reference: ref }, code: code(SNOMED, '73211009', 'Diabète sucré') });
  if (patient.hta) ajouter({ resourceType: 'Condition', id: `${patient.id}-hta`, subject: { reference: ref }, code: code(SNOMED, '38341003', 'Hypertension artérielle') });

  for (const b of patient.bilans) {
    if (b.creatinine != null) ajouter(observation(`${b.id}-creat`, ref, b.date_bilan, '14682-9', 'Créatinine sérique', quantite(b.creatinine, 'µmol/L', 'umol/L')));
    ajouter(observation(`${b.id}-dfg`, ref, b.date_bilan, '98979-8', 'DFG estimé (CKD-EPI 2021)', quantite(b.dfg, 'mL/min/1.73m2', 'mL/min/{1.73_m2}')));
    if (b.rac != null) ajouter(observation(`${b.id}-rac`, ref, b.date_bilan, '9318-7', 'Rapport albumine/créatinine urinaire', quantite(b.rac, 'mg/g', 'mg/g')));
    if (b.hba1c != null) ajouter(observation(`${b.id}-hba1c`, ref, b.date_bilan, '4548-4', 'HbA1c', quantite(b.hba1c, '%', '%')));
  }
  for (const m of patient.mesures) {
    ajouter({
      resourceType: 'Observation', id: m.id, status: 'final',
      category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
      code: code(LOINC, '85354-9', 'Pression artérielle'),
      subject: { reference: ref }, effectiveDateTime: m.date_mesure,
      component: [
        { code: code(LOINC, '8480-6', 'Systolique'), valueQuantity: quantite(m.systolique, 'mmHg', 'mm[Hg]') },
        { code: code(LOINC, '8462-4', 'Diastolique'), valueQuantity: quantite(m.diastolique, 'mmHg', 'mm[Hg]') },
      ],
    });
  }
  for (const p of patient.prescriptions) {
    ajouter({ resourceType: 'MedicationStatement', id: p.id, status: 'active', subject: { reference: ref }, medicationCodeableConcept: { text: p.medicament }, effectiveDateTime: p.date_prescription });
  }
  const ia = patient.analyse?.ia;
  if (ia?.statut === 'calcule') {
    ajouter({
      resourceType: 'RiskAssessment', id: `${patient.id}-risque`, status: 'final', subject: { reference: ref },
      method: { text: 'Régression logistique NéphroAlert (cohorte CHARLS)' },
      prediction: [{ outcome: { text: 'Maladie rénale chronique (DFG < 60) à 4 ans' }, probabilityDecimal: Math.round(ia.proba * 1000) / 1000 }],
    });
  }
  return { resourceType: 'Bundle', type: 'collection', timestamp: new Date().toISOString(), entry: entrees };
}

// Fait télécharger un objet JSON au navigateur
export function telechargerJson(objet, nomFichier) {
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([JSON.stringify(objet, null, 2)], { type: 'application/fhir+json' }));
  lien.download = nomFichier;
  lien.click();
  URL.revokeObjectURL(lien.href);
}
