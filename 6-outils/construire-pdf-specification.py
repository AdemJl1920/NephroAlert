# build.py : génère la spécification de l'IA de NéphroAlert en PDF (HTML -> Chromium -> PDF)
import json, math
from pathlib import Path
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter

ICI = Path(__file__).parent
G = json.loads((ICI / 'graph.json').read_text())
R = G['resume']
POL = Path('/tmp/polices')
v = lambda x: str(x).replace('.', ',')  # virgule décimale

def police(fam, dossier, fichier, poids, style='normal'):
    return f"@font-face{{font-family:'{fam}';src:url('file://{POL}/{dossier}/files/{fichier}') format('woff2');font-weight:{poids};font-style:{style}}}"

POLICES = '\n'.join([
    police('Sora', 'fontsource-sora-5.3.0', 'sora-latin-600-normal.woff2', 600),
    police('Sora', 'fontsource-sora-5.3.0', 'sora-latin-700-normal.woff2', 700),
    police('Plex', 'fontsource-ibm-plex-sans-5.3.0', 'ibm-plex-sans-latin-400-normal.woff2', 400),
    police('Plex', 'fontsource-ibm-plex-sans-5.3.0', 'ibm-plex-sans-latin-400-italic.woff2', 400, 'italic'),
    police('Plex', 'fontsource-ibm-plex-sans-5.3.0', 'ibm-plex-sans-latin-500-normal.woff2', 500),
    police('Plex', 'fontsource-ibm-plex-sans-5.3.0', 'ibm-plex-sans-latin-600-normal.woff2', 600),
    police('Plex', 'fontsource-ibm-plex-sans-5.3.0', 'ibm-plex-sans-latin-700-normal.woff2', 700),
    police('Mono', 'fontsource-ibm-plex-mono-5.3.0', 'ibm-plex-mono-latin-400-normal.woff2', 400),
    police('Mono', 'fontsource-ibm-plex-mono-5.3.0', 'ibm-plex-mono-latin-500-normal.woff2', 500),
])

CSS = POLICES + """
:root { --encre:#062c3a; --encre2:#0b4257; --papier:#eef3f2; --sarcelle:#0fa697; --sarcelle-pale:#d3f2ec;
  --corail:#e8573f; --corail-pale:#fce4de; --ambre:#c98a12; --ambre-pale:#fbefd2; --trait:#d5e0df; --gris:#5a6f75; }
* { box-sizing:border-box; }
html { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
body { margin:0; font:9.6pt/1.55 'Plex', 'Inter', 'DejaVu Sans', sans-serif; color:var(--encre); }
h1, h2, h3 { font-family:'Sora', 'Plex', sans-serif; letter-spacing:-.01em; color:var(--encre); }
h2 { font-size:17pt; margin:0 0 4mm; line-height:1.2; break-after:avoid; }
h2 .num { color:var(--sarcelle); margin-right:3mm; }
h3 { font-size:11pt; margin:5mm 0 2mm; break-after:avoid; }
h2 + .chapeau, h3 + * { break-before:avoid; }
.garde { break-inside:avoid; }
p { margin:0 0 2.6mm; max-width:165mm; }
p.chapeau { font-size:10.6pt; color:var(--encre2); margin-bottom:5mm; }
section.chap { margin-top:10mm; }
section.chap.page { break-before:page; margin-top:0; }
section.chap.suite { break-before:auto; margin-top:9mm; }
ul { margin:0 0 3mm; padding-left:5mm; } li { margin-bottom:1.2mm; }
b, strong { font-weight:600; }
.mono, code { font-family:'Mono', 'DejaVu Sans Mono', monospace; font-size:8.6pt; }
.note { font-size:8.3pt; color:var(--gris); }
.gris { color:var(--gris); }

table { width:100%; border-collapse:collapse; margin:2mm 0 4mm; font-size:8.9pt; break-inside:avoid; }
th { text-align:left; font-weight:600; font-size:8.1pt; color:var(--gris); padding:1.6mm 2.2mm; border-bottom:1.2px solid var(--encre); vertical-align:bottom; }
td { padding:1.7mm 2.2mm; border-bottom:.6px solid var(--trait); vertical-align:top; font-variant-numeric:tabular-nums; }
td.n, th.n { text-align:right; }
tr.fort td { font-weight:600; background:var(--papier); }

.formule { background:var(--papier); border-left:1.2mm solid var(--sarcelle); padding:3.2mm 4.5mm; margin:2mm 0 4mm; border-radius:0 2mm 2mm 0; break-inside:avoid; }
.formule .mono { font-size:9pt; line-height:1.75; white-space:pre; display:block; }
.encadre { border:1px solid var(--trait); border-radius:2.5mm; padding:3.5mm 4.5mm; margin:2mm 0 4mm; break-inside:avoid; }
.encadre.alerte { border-color:#f2b8ab; background:#fff7f5; }
.encadre h3 { margin-top:0; }
.deux { display:grid; grid-template-columns:1fr 1fr; gap:6mm; align-items:start; break-inside:avoid; }
.deux > * { min-width:0; }

/* Les chiffres clés : le seul bandeau sombre du document */
.chiffres { display:grid; grid-template-columns:repeat(4,1fr); background:var(--encre); color:#fff; border-radius:3mm; padding:5mm 0; margin:3mm 0 7mm; }
.chiffres div { padding:0 5mm; border-left:1px solid var(--encre2); display:flex; flex-direction:column; gap:.5mm; }
.chiffres div:first-child { border-left:0; }
.chiffres b { font-family:'Sora'; font-size:19pt; font-weight:700; color:var(--sarcelle); line-height:1.1; }
.chiffres span { font-weight:600; font-size:9pt; }
.chiffres small { color:#8fb0b7; font-size:7.8pt; line-height:1.35; }

.sommaire { columns:2; column-gap:10mm; font-size:9.6pt; margin:0; padding:0; list-style:none; }
.sommaire li { display:flex; gap:3mm; padding:1.6mm 0; border-bottom:.6px solid var(--trait); break-inside:avoid; }
.sommaire li b { color:var(--sarcelle); width:6mm; }

.matrice { display:grid; grid-template-columns:1fr 1fr; gap:2mm; margin:2mm 0 3mm; }
.matrice div { border-radius:2mm; padding:2.6mm 3.4mm; font-size:8.4pt; color:var(--encre2); }
.matrice b { display:block; font-family:'Sora'; font-size:15pt; color:var(--encre); }
.m-vp { background:var(--sarcelle-pale); } .m-fn { background:var(--corail-pale); } .m-fn b { color:var(--corail); }
.m-fp { background:var(--ambre-pale); } .m-vn { background:var(--papier); }

.puce { display:inline-block; font-size:7.6pt; font-weight:600; padding:.3mm 2mm; border-radius:5mm; white-space:nowrap; }
.p-prim { background:var(--sarcelle-pale); } .p-sec { background:var(--ambre-pale); } .p-ter { background:var(--corail-pale); color:#b23a26; }
.ia { background:#e7e3fb; color:#4a3bb8; }

figure { margin:2mm 0 4mm; break-inside:avoid; }
figcaption { font-size:8.2pt; color:var(--gris); margin-top:1.5mm; }
svg text { font-family:'Plex', sans-serif; }
.kdigo td { text-align:center; font-weight:600; font-size:8.6pt; border:2px solid #fff; padding:1.6mm 1mm; }
.k0 { background:#7cc59a; } .k1 { background:#f3d36b; } .k2 { background:#f0a259; } .k3 { background:#e06a5a; color:#fff; }
.kdigo th { text-align:center; border:0; }
.ref li { font-size:8.6pt; margin-bottom:1.8mm; }
.barres, .contrib { display:grid; gap:1.4mm; font-size:8.6pt; }
.bl { display:grid; grid-template-columns:24mm 1fr 25mm; gap:2.5mm; align-items:center; }
.contrib .bl { grid-template-columns:22mm 1fr 12mm; }
.bl i { display:block; height:2.4mm; border-radius:1.2mm; background:var(--papier); overflow:hidden; }
.bl em { display:block; height:100%; border-radius:1.2mm; }
.contrib em { background:var(--corail); }
.bl b { font-weight:600; font-variant-numeric:tabular-nums; white-space:nowrap; }
.bl small { font-weight:400; color:var(--gris); font-size:7.6pt; }
.flux { display:grid; gap:1.6mm; }
.fl { display:flex; align-items:center; gap:3mm; font-size:8.8pt; color:var(--encre2); }
.fl i { display:block; background:var(--papier); border-radius:1.5mm; padding:1.6mm 3mm; font-style:normal; flex-shrink:0; }
.fl b { font-family:'Sora'; font-size:11pt; color:var(--encre); }
.fl.dernier i { background:var(--corail-pale); } .fl.dernier b { color:var(--corail); }
.taux { display:grid; gap:3mm; margin-bottom:2mm; }
.taux h4 { margin:0 0 1.2mm; font-size:8.6pt; font-weight:600; color:var(--gris); }
.taux .bl { grid-template-columns:30mm 1fr 30mm; }
.trois { display:grid; grid-template-columns:1fr 1fr 1fr; gap:5mm; align-items:start; }
.trois > * { min-width:0; }
"""

# ---------- Petits graphiques en SVG ----------
def barres(lignes, maxi, couleur='var(--corail)'):
    """Barres horizontales en HTML : (libellé, valeur, texte à droite)."""
    return '<div class="barres">' + ''.join(
        f'<div class="bl"><span>{nom}</span><i><em style="width:{max(val / maxi * 100, 1.5):.1f}%;background:{couleur}"></em></i><b>{droite}</b></div>'
        for nom, val, droite in lignes) + '</div>'

def flux():
    e = R['flux']
    return '<div class="flux">' + ''.join(
        f'<div class="fl{" dernier" if i == len(e) - 1 else ""}"><i style="width:{18 + 42 * math.sqrt(x["n"] / e[0]["n"]):.1f}%"><b>{x["n"]:,}</b></i><span>{x["etape"]}</span></div>'.replace(',', '\u202f')
        for i, x in enumerate(e)) + '</div>'

def roc():
    X = lambda x: 34 + x * 200; Y = lambda y: 214 - y * 200
    pts = ' '.join(f'{X(a):.1f},{Y(b):.1f}' for a, b in G['roc'])
    sx, sy = 105 / 435, 45 / 56  # le seuil de 4 % sur Tawam
    return f'''<svg viewBox="0 0 250 240" width="100%">
      <rect x="34" y="14" width="200" height="200" fill="#eef3f2"/>
      <line x1="34" y1="214" x2="234" y2="14" stroke="#5a6f75" stroke-dasharray="3 3"/>
      <polyline points="{pts}" fill="none" stroke="#0fa697" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="{X(sx):.1f}" cy="{Y(sy):.1f}" r="4.5" fill="#e8573f" stroke="#fff" stroke-width="1.5"/>
      <text x="{X(sx) + 8:.1f}" y="{Y(sy) + 13:.1f}" font-size="8.5" fill="#e8573f" font-weight="600">seuil 4 %</text>
      <text x="134" y="237" font-size="8" fill="#5a6f75" text-anchor="middle">fausses alertes (1 − spécificité)</text>
      <text x="12" y="114" font-size="8" fill="#5a6f75" text-anchor="middle" transform="rotate(-90 12 114)">sensibilité</text>
      <text x="34" y="224" font-size="7.5" fill="#5a6f75" text-anchor="middle">0</text><text x="234" y="224" font-size="7.5" fill="#5a6f75" text-anchor="middle">1</text><text x="28" y="17" font-size="7.5" fill="#5a6f75" text-anchor="end">1</text>
      <text x="150" y="150" font-size="11" font-family="Sora" font-weight="700" fill="#062c3a">AUC 0,851</text>
    </svg>'''

def etalonnage():
    e = R['etalonnage']; s = ['<svg viewBox="0 0 300 175" width="100%">']
    base = 140; echelle = 125 / 12
    for k in range(0, 13, 4):
        y = base - k * echelle
        s.append(f'<line x1="30" x2="295" y1="{y:.1f}" y2="{y:.1f}" stroke="#d5e0df" stroke-width=".6"/><text x="24" y="{y + 3:.1f}" font-size="7.5" text-anchor="end" fill="#5a6f75">{k} %</text>')
    for i, g in enumerate(e):
        x = 42 + i * 51
        for j, (cle, coul) in enumerate([('predit', '#062c3a'), ('observe', '#0fa697')]):
            h = g[cle] * echelle
            s.append(f'<rect x="{x + j * 19}" y="{base - h:.1f}" width="17" height="{h:.1f}" rx="2" fill="{coul}"/>')
            s.append(f'<text x="{x + j * 19 + 8.5}" y="{base - h - 3:.1f}" font-size="7" text-anchor="middle" fill="{coul}">{v(g[cle])}</text>')
        s.append(f'<text x="{x + 18}" y="{base + 12}" font-size="8" text-anchor="middle" fill="#5a6f75">{["1er","2e","3e","4e","5e"][i]}</text>')
    s.append('<rect x="40" y="160" width="9" height="9" rx="2" fill="#062c3a"/><text x="53" y="168" font-size="8" fill="#0b4257">risque prédit moyen</text>')
    s.append('<rect x="150" y="160" width="9" height="9" rx="2" fill="#0fa697"/><text x="163" y="168" font-size="8" fill="#0b4257">taux de MRC observé</text>')
    s.append('</svg>')
    return ''.join(s)

def contributions():
    c = [('DFG 70', 1.897), ('Âge 74 ans', 0.405), ('Diabète', 0.258), ('HTA', 0.077), ('Sexe masculin', 0.004)]
    return '<div class="contrib">' + ''.join(
        f'<div class="bl"><span>{nom}</span><i><em style="width:{max(e / 2 * 100, 1):.1f}%"></em></i><b>+{v(e)}</b></div>' for nom, e in c) + '</div>'

def architecture():
    def boite(x, y, w, h, titre, sous, fond='#fff', bord='#d5e0df', coul='#062c3a'):
        return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fond}" stroke="{bord}" stroke-width="1.2"/>'
                f'<text x="{x + 10}" y="{y + 18}" font-family="Sora" font-weight="700" font-size="10" fill="{coul}">{titre}</text>'
                + ''.join(f'<text x="{x + 10}" y="{y + 33 + k * 12}" font-size="8.2" fill="{"#c5d8dc" if fond == "#062c3a" else "#5a6f75"}">{l}</text>' for k, l in enumerate(sous)))
    fl = lambda x1, y1, x2, y2: f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#0b4257" stroke-width="1.3" marker-end="url(#f)"/>'
    return f'''<svg viewBox="0 0 520 250" width="100%">
      <defs><marker id="f" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="#0b4257"/></marker></defs>
      {boite(0, 74, 112, 92, 'Dossier patient', ['bilans (créatinine, RAC)', 'auto-mesures de tension', 'prescriptions', 'âge, sexe, terrain'], '#eef3f2', '#eef3f2')}
      {boite(150, 0, 170, 64, 'A. Modèle prédictif', ['régression logistique (CHARLS)', 'risque de MRC à 4 ans'], '#fff', '#0fa697')}
      {boite(150, 74, 170, 64, 'B. Règles cliniques', ['8 règles KDIGO en JSON', 'json-rules-engine'], '#fff', '#c98a12')}
      {boite(150, 148, 170, 64, 'C. Calculs de référence', ['CKD-EPI 2021, stades KDIGO,', 'KFRE, fréquence de suivi'])}
      {boite(150, 222 - 4, 170, 30, 'D. Rédaction sans IA générative', [])}
      {boite(360, 40, 160, 76, 'Alertes proposées', ['une par type et par patient', 'triées par urgence'], '#062c3a', '#062c3a', '#fff')}
      {boite(360, 140, 160, 76, 'Médecin', ['valide ou rejette', 'décision tracée (journal)', 'messages, courrier'], '#fff', '#062c3a')}
      {fl(112, 100, 148, 34)}{fl(112, 115, 148, 106)}{fl(112, 130, 148, 178)}{fl(112, 150, 148, 232)}
      {fl(320, 34, 358, 70)}{fl(320, 106, 358, 88)}{fl(440, 116, 440, 138)}
      {fl(320, 232, 358, 196)}
    </svg>'''

# ---------- Le texte ----------
fl = R['flux']; car = R['caracteristiques']
taux = lambda cle: barres([(g['groupe'], g['taux'], f"{v(g['taux'])} %<small> {g['cas']}/{g['n']}</small>") for g in R[cle]], max(g['taux'] for g in R[cle]) * 1.05)

CORPS = f"""
<section>
  <h2>En bref</h2>
  <p class="chapeau">NéphroAlert aide le médecin généraliste à prévenir la maladie rénale chronique (MRC) chez ses patients
  diabétiques ou hypertendus. L'intelligence artificielle de la plateforme ne pose aucun diagnostic et ne prescrit rien :
  elle calcule un risque, applique des règles cliniques publiées et propose des alertes que le médecin valide ou rejette.</p>
  <div class="chiffres">
    <div><b>6&#8239;337</b><span>adultes d'apprentissage</span><small>cohorte CHARLS (Chine), suivis de 2011 à 2015</small></div>
    <div><b>0,758</b><span>AUC en validation croisée</span><small>5 plis × 20 répétitions, sur CHARLS</small></div>
    <div><b>0,851</b><span>AUC en validation externe</span><small>491 patients de la cohorte Tawam (Émirats)</small></div>
    <div><b>8</b><span>règles cliniques KDIGO</span><small>dans un fichier JSON relisible par un médecin</small></div>
  </div>
  <p>Ce document décrit chaque brique de l'IA telle qu'elle fonctionne dans le prototype en ligne
  (nephroalert.vercel.app) : les données d'apprentissage, le modèle et ses coefficients, son évaluation, la manière dont il
  explique ses résultats, les règles cliniques, les calculs de référence, la rédaction automatique, puis les limites.
  Tous les chiffres viennent des scripts d'apprentissage et du code de l'application (liste en annexe A).</p>
  <h3>Sommaire</h3>
  <ol class="sommaire">
    <li><b>1</b>Rôle de l'IA dans NéphroAlert</li><li><b>2</b>Données d'apprentissage : CHARLS</li>
    <li><b>3</b>Le modèle prédictif</li><li><b>4</b>Évaluation et validation externe</li>
    <li><b>5</b>Explicabilité</li><li><b>6</b>Moteur de règles cliniques</li>
    <li><b>7</b>Calculs cliniques de référence</li><li><b>8</b>Rédaction sans IA générative</li>
    <li><b>9</b>Sécurité, confidentialité, éthique</li><li><b>10</b>Limites et pistes</li>
    <li><b>A</b>Fichiers sources</li><li><b>B</b>Glossaire et références</li>
  </ol>
</section>

<section class="chap page">
  <h2><span class="num">1</span>Rôle de l'IA dans NéphroAlert</h2>
  <p class="chapeau">L'IA de NéphroAlert est un système d'aide à la décision en quatre briques, toutes exécutées dans le
  navigateur du médecin, à partir du dossier du patient.</p>
  <figure style="width:82%">{architecture()}<figcaption>Figure 1. Les quatre briques et le circuit d'une alerte, du dossier jusqu'à la décision du médecin.</figcaption></figure>
  <table>
    <tr><th style="width:27%">Brique</th><th style="width:38%">Ce qu'elle fait</th><th>Type</th></tr>
    <tr><td><b>A. Modèle prédictif</b></td><td>Estime le risque qu'un patient au rein encore normal (DFG ≥ 60) développe une MRC dans les 4 ans.</td><td>Apprentissage automatique (régression logistique) sur une cohorte réelle</td></tr>
    <tr><td><b>B. Règles cliniques</b></td><td>Repère les situations décrites par les recommandations : dépistage en retard, albuminurie, MRC confirmée, baisse rapide du DFG, AINS, HTA non contrôlée.</td><td>Système expert (règles explicites, seuils KDIGO)</td></tr>
    <tr><td><b>C. Calculs de référence</b></td><td>DFG à partir de la créatinine, stade KDIGO, risque de dialyse (KFRE), date du prochain bilan.</td><td>Formules publiées, sans apprentissage</td></tr>
    <tr><td><b>D. Rédaction</b></td><td>Synthèse du dossier, courrier au néphrologue et son annexe PDF.</td><td>Modèles de texte remplis avec les valeurs du dossier</td></tr>
  </table>
  <h3>Principe : le médecin décide</h3>
  <p>Chaque alerte est une <b>proposition</b>. Le médecin la valide ou la rejette ; la base enregistre qui a décidé et quand
  (journal des décisions). Le patient ne voit jamais son score de risque : il voit ses propres mesures, la date de son prochain
  bilan et les messages de son médecin.</p>
  <h3>Les trois niveaux de prévention couverts</h3>
  <table>
    <tr><th style="width:22%">Niveau</th><th>Objectif</th><th style="width:40%">Briques de l'IA</th></tr>
    <tr><td><span class="puce p-prim">Primaire</span></td><td>Éviter que la MRC apparaisse</td><td>Risque prédit par le modèle, HTA non contrôlée</td></tr>
    <tr><td><span class="puce p-sec">Secondaire</span></td><td>La détecter tôt</td><td>Dépistage, albuminurie, MRC confirmée</td></tr>
    <tr><td><span class="puce p-ter">Tertiaire</span></td><td>Ralentir son évolution</td><td>Baisse rapide du DFG, AINS, KFRE, courrier au néphrologue</td></tr>
  </table>
</section>

<section class="chap">
  <h2><span class="num">2</span>Données d'apprentissage : la cohorte CHARLS</h2>
  <p class="chapeau">Le modèle a appris sur la China Health and Retirement Longitudinal Study (CHARLS), une enquête nationale
  chinoise auprès des adultes de 45 ans et plus, avec prise de sang en 2011 et en 2015.</p>
  <p>L'accès aux données a été demandé à l'université de Pékin et obtenu fin novembre 2026. Les données individuelles restent
  sur l'ordinateur de l'équipe : l'application en ligne ne contient que les coefficients du modèle et des statistiques agrégées.</p>
  <figure>{flux()}<figcaption>Figure 2. Construction de la cohorte. Les {R['exclus_mrc_2011']} participants qui avaient déjà une MRC en 2011 sont exclus : on prédit l'apparition de la maladie.</figcaption></figure>
  <div class="deux">
    <div>
      <h3>Définitions</h3>
      <table>
        <tr><th style="width:30%">Variable</th><th>Définition (vague 2011)</th></tr>
        <tr><td>Âge</td><td>2011 − année de naissance</td></tr>
        <tr><td>Diabète</td><td>Déclaré, ou HbA1c ≥ 6,5 %, ou glycémie à jeun ≥ 126 mg/dL</td></tr>
        <tr><td>HTA</td><td>Déclarée, ou moyenne de 3 mesures ≥ 140/90 mmHg</td></tr>
        <tr><td>DFG</td><td>CKD-EPI 2021 (sans coefficient ethnique)</td></tr>
        <tr><td><b>MRC (événement)</b></td><td>DFG de 2015 &lt; 60, même formule, âge + 4 ans</td></tr>
      </table>
    </div>
    <div>
      <h3>Caractéristiques des 6&#8239;337 participants</h3>
      <table>
        <tr><td>Âge moyen</td><td class="n">{v(car['age_moyen'])} ans (± {v(car['age_et'])})</td></tr>
        <tr><td>Hommes</td><td class="n">{v(car['hommes'])} %</td></tr>
        <tr><td>Diabète</td><td class="n">{v(car['diabete'])} %</td></tr>
        <tr><td>HTA</td><td class="n">{v(car['hta'])} %</td></tr>
        <tr><td>DFG moyen en 2011</td><td class="n">{v(car['dfg_moyen'])} mL/min/1,73 m²</td></tr>
        <tr class="fort"><td>MRC apparue en 4 ans</td><td class="n">252 (4,0 %)</td></tr>
      </table>
    </div>
  </div>
  <h3>Taux de MRC à 4 ans selon le profil</h3>
  <div class="taux garde">
    <div><h4>DFG de départ (mL/min/1,73 m²)</h4>{taux('par_dfg')}</div>
    <div><h4>Âge</h4>{taux('par_age')}</div>
    <div><h4>Terrain</h4>{taux('par_terrain')}</div>
  </div>
  <p class="note">Nombre de MRC sur l'effectif du groupe. Le DFG de départ sépare le mieux les patients : c'est la variable la plus forte du modèle.</p>
</section>

<section class="chap">
  <h2><span class="num">3</span>Le modèle prédictif</h2>
  <p class="chapeau">Une régression logistique à cinq variables, toutes connues du médecin généraliste lors d'une consultation
  ordinaire. Elle donne la probabilité qu'un patient au DFG encore ≥ 60 ait un DFG &lt; 60 quatre ans plus tard.</p>
  <h3>Pourquoi une régression logistique</h3>
  <ul>
    <li><b>Explicable</b> : chaque coefficient se lit comme un effet sur le risque, et l'effet de chaque variable pour un patient donné peut être affiché (section 5).</li>
    <li><b>Adaptée à la taille des données</b> : 252 cas seulement ; un modèle plus complexe surapprendrait.</li>
    <li><b>Publiable et vérifiable</b> : six nombres suffisent à refaire le calcul, dans le navigateur, sans serveur d'IA.</li>
  </ul>
  <h3>Coefficients</h3>
  <table>
    <tr><th>Variable</th><th>Codage</th><th class="n">Coefficient</th><th class="n">Rapport de cotes (OR)</th><th>Lecture</th></tr>
    <tr><td>Âge</td><td>années</td><td class="n">0,0267</td><td class="n">1,027 par an</td><td>× 1,31 pour 10 ans de plus</td></tr>
    <tr><td>Sexe masculin</td><td>1 = homme</td><td class="n">0,0070</td><td class="n">1,007</td><td>effet négligeable</td></tr>
    <tr><td>Diabète</td><td>1 = oui</td><td class="n">0,3034</td><td class="n">1,354</td><td>cote du risque + 35 %</td></tr>
    <tr><td>HTA</td><td>1 = oui</td><td class="n">0,1289</td><td class="n">1,138</td><td>cote du risque + 14 %</td></tr>
    <tr><td>DFG</td><td>mL/min/1,73 m²</td><td class="n">−0,0696</td><td class="n">0,933 par point</td><td>cote divisée par 2 pour 10 points de plus</td></tr>
    <tr><td>Constante</td><td></td><td class="n">1,4047</td><td></td><td></td></tr>
  </table>
  <div class="formule">
    <div class="mono">z      = 1,4047 + 0,0267 × âge + 0,0070 × homme
         + 0,3034 × diabète + 0,1289 × HTA − 0,0696 × DFG
risque = 1 / (1 + e<sup>−z</sup>)</div>
  </div>
  <p class="note">Apprentissage : scikit-learn, LogisticRegression (régularisation L2 par défaut), sur 70 % de la cohorte.
  Les coefficients sont arrondis à 4 décimales dans l'application (fichier modeleIA.js).</p>
  <h3>Domaine d'application</h3>
  <table>
    <tr><th style="width:34%">Situation du patient</th><th style="width:22%">Statut</th><th>Ce que fait NéphroAlert</th></tr>
    <tr><td>Dernier DFG ≥ 60</td><td class="mono">calcule</td><td>Calcule le risque à 4 ans et l'explique</td></tr>
    <tr><td>Dernier DFG &lt; 60</td><td class="mono">mrc_presente</td><td>Pas de prédiction (la MRC est déjà là) : règles KDIGO et KFRE prennent le relais</td></tr>
    <tr><td>Aucun bilan</td><td class="mono">pas_de_bilan</td><td>Pas de prédiction : alerte de dépistage si le patient est diabétique ou hypertendu</td></tr>
  </table>
  <h3>Seuils de risque</h3>
  <p>Le seuil d'alerte est fixé à <b>4 %</b>, soit le taux moyen de MRC à 4 ans dans CHARLS : au-dessus, le patient est plus
  à risque que la moyenne. Entre 2 et 4 %, le risque est dit modéré ; sous 2 %, faible. Trois seuils ont été comparés sur le jeu de test :</p>
  <table>
    <tr><th>Seuil</th><th class="n">Patients alertés</th><th class="n">Malades repérés (sensibilité)</th><th class="n">Spécificité</th><th class="n">Alertes justes (VPP)</th></tr>
    <tr><td>2,2 %</td><td class="n">50,5 %</td><td class="n">76,3 %</td><td class="n">50,5 %</td><td class="n">6,0 %</td></tr>
    <tr class="fort"><td>4 % (retenu)</td><td class="n">29,2 %</td><td class="n">65,8 %</td><td class="n">72,3 %</td><td class="n">9,0 %</td></tr>
    <tr><td>7,2 %</td><td class="n">14,6 %</td><td class="n">53,9 %</td><td class="n">87,0 %</td><td class="n">14,7 %</td></tr>
  </table>
  <p class="note">Calculé sur les 1&#8239;902 patients du jeu de test avec les coefficients arrondis de l'application. Au seuil de 4 %,
  le modèle non arrondi donne 552 alertes au lieu de 555 (les mêmes 50 malades repérés) : ce sont ses chiffres qui figurent en section 4.
  Le seuil de 4 % est un compromis : une alerte coûte une prise de sang et une analyse d'urine, alors qu'une MRC non vue progresse sans bruit.</p>
</section>

<section class="chap">
  <h2><span class="num">4</span>Évaluation et validation externe</h2>
  <p class="chapeau">Le modèle a été évalué trois fois : sur une partie de CHARLS jamais vue pendant l'apprentissage, par
  validation croisée, puis sur une autre population, dans un autre pays.</p>
  <h3>Protocole</h3>
  <ul>
    <li><b>Découpage stratifié 70 / 30</b> : 4&#8239;435 patients pour apprendre (176 MRC), 1&#8239;902 pour tester (76 MRC).</li>
    <li><b>Validation croisée répétée</b> sur toute la cohorte : 5 plis × 20 répétitions, soit 100 modèles.</li>
    <li><b>Intervalle de confiance</b> de l'AUC de test par bootstrap (2&#8239;000 tirages).</li>
    <li><b>Validation externe</b> sur la cohorte Tawam, que le modèle n'a jamais vue.</li>
  </ul>
  <div class="deux">
    <div>
      <h3>Sur CHARLS (jeu de test)</h3>
      <table>
        <tr><td>AUC du jeu de test</td><td class="n"><b>0,768</b> [IC 95 % 0,704 – 0,827]</td></tr>
        <tr class="fort"><td>AUC en validation croisée</td><td class="n">0,758</td></tr>
      </table>
      <p class="note">L'application affiche 0,758, la valeur la plus prudente.</p>
      <p style="margin-top:3mm"><b>Au seuil de 4 %</b> (552 patients alertés sur 1&#8239;902) :</p>
      <div class="matrice">
        <div class="m-vp"><b>50</b>malades repérés</div><div class="m-fn"><b>26</b>malades manqués</div>
        <div class="m-fp"><b>502</b>fausses alertes</div><div class="m-vn"><b>1&#8239;324</b>bien laissés tranquilles</div>
      </div>
      <p>Sensibilité 65,8 %, spécificité 72,5 %. Valeur prédictive négative 98,1 % : un patient non alerté
      a moins de 2 % de risque de développer une MRC en 4 ans.</p>
    </div>
    <div>
      <h3>Étalonnage</h3>
      <figure>{etalonnage()}<figcaption>Figure 3. Jeu de test réparti en cinq groupes (cinquièmes) de risque prédit croissant (≈ 380 patients chacun).
      Le risque prédit suit le taux observé, sauf aux 3e et 4e cinquièmes, où les effectifs de cas sont faibles.</figcaption></figure>
    </div>
  </div>
  <div class="encadre">
    <h3>Validation externe : cohorte Tawam (Émirats arabes unis)</h3>
    <div class="deux">
      <div>
        <p>491 adultes à haut risque cardiovasculaire suivis à l'hôpital Tawam (Al-Shamsi et al., PLOS ONE 2018), avec un suivi
        médian de 93 mois. 56 ont développé une MRC. Population différente de CHARLS : plus jeune (53 ans en moyenne), plus souvent
        diabétique (44 %) et hypertendue (68 %).</p>
        <table>
          <tr class="fort"><td>AUC</td><td class="n">0,851</td></tr>
          <tr><td>Sensibilité (seuil 4 %)</td><td class="n">80,4 % (45 / 56)</td></tr>
          <tr><td>Spécificité</td><td class="n">75,9 % (330 / 435)</td></tr>
          <tr><td>Patients alertés</td><td class="n">150 (30 % d'alertes justes)</td></tr>
        </table>
        <p class="note">L'onglet « Évaluation du modèle » de la plateforme recalcule cette AUC en direct à partir des 491 patients.
        Le suivi plus long (environ 8 ans au lieu de 4) laisse plus de cas apparaître : l'AUC mesure la capacité à classer les patients,
        pas l'exactitude des pourcentages dans cette population.</p>
      </div>
      <figure>{roc()}<figcaption>Figure 4. Courbe ROC sur Tawam.</figcaption></figure>
    </div>
  </div>
</section>

<section class="chap">
  <h2><span class="num">5</span>Explicabilité</h2>
  <p class="chapeau">Pour chaque patient, NéphroAlert montre ce qui pèse dans son risque, en le comparant au patient moyen de la cohorte d'apprentissage.</p>
  <div class="formule"><div class="mono">contribution = coefficient × (valeur du patient − moyenne de CHARLS)</div></div>
  <p>Moyennes de référence : âge 58,85 ans ; 46 % d'hommes ; 15 % de diabétiques ; 40 % d'hypertendus ; DFG 97,25. Une contribution
  positive augmente le risque, une négative le diminue. Les contributions sont triées par importance et affichées en barres
  de part et d'autre d'un axe central. Ces contributions s'additionnent exactement sur l'échelle du log-odds : c'est la décomposition naturelle d'un modèle linéaire.</p>
  <div class="encadre">
    <h3>Exemple : patient fictif de la démonstration</h3>
    <div class="deux">
      <div>
        <p>Homme de 74 ans, diabétique et hypertendu, dernier DFG à 70.</p>
        <div class="formule" style="margin-top:0"><div class="mono">z = 1,4047 + 0,0267×74 + 0,0070
    + 0,3034 + 0,1289 − 0,0696×70
  = −1,052
risque = 1 / (1 + e<sup>1,052</sup>) = <b>25,9 %</b></div></div>
        <p>Le patient moyen de CHARLS a un risque de 2,4 %. Ici, c'est surtout le DFG déjà bas qui fait monter le risque,
        bien plus que le diabète. Le patient est classé « risque élevé » (≥ 4 %) et une alerte IA est proposée au médecin.</p>
      </div>
      <figure>{contributions()}<figcaption>Figure 5. Contributions (log-odds) par rapport au patient moyen.</figcaption></figure>
    </div>
  </div>
  <h3>Le simulateur « Et si ? »</h3>
  <p>Dans la fiche patient, le médecin peut modifier l'âge (jusqu'à 15 ans de plus), le DFG (60 à 120), le diabète ou l'HTA : le
  risque est recalculé instantanément avec la même formule. L'outil montre au médecin et au patient l'effet d'un DFG préservé ;
  il ne modélise pas l'équilibre du diabète ou de la tension, que le modèle ne connaît pas.</p>
</section>

<section class="chap page">
  <h2><span class="num">6</span>Moteur de règles cliniques</h2>
  <p class="chapeau">Huit règles traduisent les recommandations KDIGO en alertes. Elles sont écrites dans un fichier JSON
  (regles.json) et exécutées par la bibliothèque json-rules-engine : le code ne contient aucun seuil clinique.</p>
  <h3>Étape 1 : des données brutes aux faits</h3>
  <table>
    <tr><th style="width:27%">Fait</th><th>Calcul</th></tr>
    <tr><td class="mono">aRisque</td><td>Patient diabétique ou hypertendu</td></tr>
    <tr><td class="mono">dfg, rac</td><td>Valeurs du dernier bilan</td></tr>
    <tr><td class="mono">joursDepuisBilan</td><td>Jours écoulés depuis le dernier bilan</td></tr>
    <tr><td class="mono">dfgBasIlYa3Mois</td><td>Un DFG &lt; 60 existe au moins 90 jours avant le dernier bilan</td></tr>
    <tr><td class="mono">penteDfg</td><td>Baisse du DFG par an, entre le dernier bilan et un bilan d'au moins 6 mois plus ancien</td></tr>
    <tr><td class="mono">ainsPrescrit</td><td>Un anti-inflammatoire non stéroïdien figure dans les prescriptions</td></tr>
    <tr><td class="mono">systolique / diastoliqueMoyenne</td><td>Moyenne des 7 dernières auto-mesures (tensiomètre connecté simulé)</td></tr>
    <tr><td class="mono">risqueIA</td><td>Probabilité calculée par le modèle (section 3)</td></tr>
  </table>
  <h3>Étape 2 : les huit règles</h3>
  <table>
    <tr><th style="width:24%">Règle</th><th style="width:13%">Prévention</th><th style="width:37%">Condition</th><th>Justification</th></tr>
    <tr><td>Dépistage jamais fait</td><td><span class="puce p-sec">secondaire</span></td><td>patient à risque et aucun bilan</td><td>Dépistage DFG + RAC des diabétiques et hypertendus</td></tr>
    <tr><td>Dépistage en retard</td><td><span class="puce p-sec">secondaire</span></td><td>patient à risque et dernier bilan &gt; 365 jours</td><td>Dépistage au moins annuel</td></tr>
    <tr><td>MRC confirmée</td><td><span class="puce p-sec">secondaire</span></td><td>DFG &lt; 60 et déjà &lt; 60 au moins 3 mois avant</td><td>Définition KDIGO : anomalie &gt; 3 mois</td></tr>
    <tr><td>Albuminurie</td><td><span class="puce p-sec">secondaire</span></td><td>RAC ≥ 30 mg/g</td><td>Stade A2 ou A3 de KDIGO</td></tr>
    <tr><td>Progression rapide</td><td><span class="puce p-ter">tertiaire</span></td><td>baisse du DFG &gt; 5 par an</td><td>Critère KDIGO d'avis néphrologique</td></tr>
    <tr><td>Médicament néphrotoxique</td><td><span class="puce p-ter">tertiaire</span></td><td>AINS prescrit et DFG &lt; 60</td><td>AINS à éviter en cas de MRC</td></tr>
    <tr><td>HTA non contrôlée</td><td><span class="puce p-prim">primaire</span></td><td>au moins 3 auto-mesures et moyenne ≥ 135/85</td><td>Seuil de l'automesure tensionnelle</td></tr>
    <tr><td>Risque élevé prédit par l'IA</td><td><span class="puce p-prim">primaire</span></td><td>risqueIA ≥ 0,04</td><td>Seuil du modèle (section 3)</td></tr>
  </table>
  <h3>Étape 3 : du moteur au médecin</h3>
  <ul>
    <li>Chaque alerte reçoit un message rempli avec les valeurs du patient, par exemple « DFG en baisse de 11,6 par an : avis néphrologique suggéré ».</li>
    <li>Une alerte d'un type donné n'est créée qu'une fois par patient (pas de doublon à chaque rechargement).</li>
    <li>Le tableau de bord place en tête les <b>alertes urgentes</b> : médicament néphrotoxique, puis baisse rapide du DFG, puis MRC confirmée.</li>
    <li>Quand le médecin valide ou rejette, un déclencheur de la base (trigger <span class="mono">tracer_decision</span>) enregistre l'auteur et l'heure : c'est le journal des décisions.</li>
    <li>Un nouveau bilan ou une nouvelle mesure de tension relance le moteur en temps réel (Supabase Realtime).</li>
  </ul>
</section>

<section class="chap">
  <h2><span class="num">7</span>Calculs cliniques de référence</h2>
  <p class="chapeau">Ces calculs n'apprennent rien : ce sont des formules publiées, codées telles quelles (fichier clinique.js) et vérifiées sur des exemples.</p>
  <h3>DFG estimé : CKD-EPI 2021</h3>
  <div class="formule"><div class="mono">DFG = 142 × min(Scr/κ, 1)<sup>α</sup> × max(Scr/κ, 1)<sup>−1,200</sup> × 0,9938<sup>âge</sup> × 1,012 [si femme]

Scr (mg/dL) = créatinine (µmol/L) ÷ 88,4
κ = 0,7 (femme) ou 0,9 (homme)      α = −0,241 (femme) ou −0,302 (homme)</div></div>
  <p>Le médecin saisit la créatinine telle que rendue par les laboratoires tunisiens (µmol/L) ; le DFG s'affiche pendant la saisie.
  Exemple : homme de 60 ans, créatinine 104 µmol/L → DFG 71. La même formule a servi à construire la cohorte CHARLS.</p>
  <div class="deux">
    <div>
      <h3>Stade KDIGO et risque de progression</h3>
      <table class="kdigo">
        <tr><th></th><th>A1<br><span class="gris">&lt; 30</span></th><th>A2<br><span class="gris">30–300</span></th><th>A3<br><span class="gris">&gt; 300</span></th></tr>
        <tr><th>G1 ≥ 90</th><td class="k0">1</td><td class="k1">1</td><td class="k2">2</td></tr>
        <tr><th>G2 60–89</th><td class="k0">1</td><td class="k1">1</td><td class="k2">2</td></tr>
        <tr><th>G3a 45–59</th><td class="k1">1</td><td class="k2">2</td><td class="k3">3</td></tr>
        <tr><th>G3b 30–44</th><td class="k2">2</td><td class="k3">3</td><td class="k3">3</td></tr>
        <tr><th>G4 15–29</th><td class="k3">3</td><td class="k3">3</td><td class="k3">4</td></tr>
        <tr><th>G5 &lt; 15</th><td class="k3">4</td><td class="k3">4</td><td class="k3">4</td></tr>
      </table>
      <p class="note">Couleur : risque de progression (vert faible, jaune modéré, orange élevé, rouge très élevé). Chiffre : nombre de bilans
      DFG + RAC conseillés par an. NéphroAlert en déduit la date du prochain bilan (dernier bilan + 12 / fréquence mois) et les rappels au patient.</p>
    </div>
    <div>
      <h3>Risque de dialyse : KFRE</h3>
      <p>Pour un patient dont la MRC est installée (DFG &lt; 60, RAC connu), l'équation de Tangri à 4 variables (calibrage hors Amérique du Nord)
      estime le risque d'insuffisance rénale terminale.</p>
      <div class="formule"><div class="mono" style="font-size:7.9pt">L = − 0,2201 (âge/10 − 7,036)
    + 0,2467 (homme − 0,5642)
    − 0,5567 (DFG/5 − 7,222)
    + 0,4510 (ln RAC − 5,137)
risque = 1 − S0<sup>exp(L)</sup>
S0 = 0,9832 (2 ans) ; 0,9365 (5 ans)</div></div>
      <p>Vérification : homme de 70 ans, DFG 36, RAC 170 mg/g → <b>1,91 %</b> à 2 ans et <b>7,18 %</b> à 5 ans.
      Au-delà de 5 % à 5 ans, NéphroAlert rappelle le critère d'adressage au néphrologue (NICE NG203).</p>
    </div>
  </div>
</section>

<section class="chap page">
  <h2><span class="num">8</span>Rédaction sans IA générative</h2>
  <p class="chapeau">La synthèse du dossier et le courrier au néphrologue sont écrits par des modèles de texte remplis avec les
  valeurs du dossier. Même dossier, même texte ; aucune valeur ne peut être inventée.</p>
  <div class="encadre alerte">
    <h3>Pourquoi l'IA générative a été retirée</h3>
    <p style="margin:0">Une première version utilisait un grand modèle de langage (Gemini) pour rédiger la synthèse. À chaque clic, le texte
    changeait, et il contenait parfois des valeurs ou des affirmations fausses. Pour un document médical, ce n'est pas acceptable :
    l'équipe a remplacé l'IA générative par une rédaction déterministe (fichier redaction.js).</p>
  </div>
  <h3>Synthèse du dossier</h3>
  <p>Trois blocs : <b>ce que montrent les données</b> (DFG, RAC, stade KDIGO, HbA1c, tension), <b>pourquoi ce niveau de risque</b>
  (les trois contributions les plus fortes du modèle, ou le KFRE si la MRC est installée, et les règles déclenchées), et
  <b>des points à discuter</b>, formulés comme des questions et déclenchés par des seuils précis :</p>
  <table>
    <tr><th style="width:46%">Condition dans le dossier</th><th>Question proposée</th></tr>
    <tr><td>AINS prescrit et DFG &lt; 60</td><td>Le traitement peut-il être arrêté ou remplacé ?</td></tr>
    <tr><td>RAC ≥ 30 chez un diabétique ou hypertendu</td><td>Un IEC ou un ARA2 est-il indiqué ? (ou : est-il à la dose maximale tolérée ?)</td></tr>
    <tr><td>Diabète, DFG ≥ 20 et (DFG &lt; 60 ou RAC ≥ 30), sans iSGLT2</td><td>Un iSGLT2 est-il envisageable ?</td></tr>
    <tr><td>HTA non contrôlée en auto-mesure</td><td>Le traitement antihypertenseur doit-il être renforcé ?</td></tr>
    <tr><td>Diabétique avec HbA1c &gt; 7 %</td><td>L'équilibre glycémique est-il à optimiser ?</td></tr>
    <tr><td>Baisse rapide, RAC &gt; 300, DFG &lt; 30 ou KFRE à 5 ans ≥ 5 %</td><td>Un avis néphrologique est-il nécessaire ?</td></tr>
    <tr><td>Dépistage en retard</td><td>Prescrire un bilan DFG + RAC ?</td></tr>
  </table>
  <h3>Courrier au néphrologue</h3>
  <p>La lettre d'adressage reprend le nom, l'âge, le terrain, l'évolution du DFG, le stade KDIGO, la tension, le risque et le motif
  (les règles déclenchées). Le médecin peut modifier le texte avant l'impression. Le PDF compte deux pages A4 : la lettre signée,
  puis une <b>annexe clinique</b> (tableau des bilans, stade KDIGO, baisse du DFG, tension, risque, traitements avec les AINS signalés),
  toujours générée à partir du dossier et jamais modifiable à la main.</p>
</section>

<section class="chap">
  <h2><span class="num">9</span>Sécurité, confidentialité, éthique</h2>
  <table>
    <tr><th style="width:28%">Principe</th><th>Mise en œuvre dans NéphroAlert</th></tr>
    <tr><td>Humain dans la boucle</td><td>Aucune alerte n'a d'effet tant que le médecin ne l'a pas validée ; chaque décision est tracée.</td></tr>
    <tr><td>Transparence</td><td>Coefficients, seuils et règles visibles dans les onglets « Évaluation du modèle » et « Règles cliniques ».</td></tr>
    <tr><td>Calcul local</td><td>Modèle, règles et rédaction s'exécutent dans le navigateur : aucune donnée patient n'est envoyée à un service d'IA externe.</td></tr>
    <tr><td>Cloisonnement des données</td><td>Supabase, avec sécurité au niveau des lignes (RLS) : un patient ne lit que son dossier ; la cohorte Tawam n'est lisible que par le médecin.</td></tr>
    <tr><td>Consentement</td><td>À la première connexion, le patient accepte l'utilisation de ses données (loi organique tunisienne n° 2004-63) et peut demander à son médecin l'accès à son dossier ou sa suppression.</td></tr>
    <tr><td>Ce que voit le patient</td><td>Ses mesures, la date de son prochain bilan, les rappels et messages de son médecin ; jamais le score de risque.</td></tr>
    <tr><td>Données CHARLS</td><td>Sous licence de l'université de Pékin : données individuelles non redistribuées, seuls les coefficients et des statistiques agrégées sont publiés. L'onglet CHARLS n'existe qu'en version locale.</td></tr>
    <tr><td>Données de démonstration</td><td>Tous les patients de la plateforme en ligne sont fictifs.</td></tr>
  </table>
  <p class="note">NéphroAlert est un prototype pédagogique. Ce n'est pas un dispositif médical certifié : un usage clinique demanderait
  une validation sur des patients tunisiens et une démarche réglementaire.</p>

  <h2 style="margin-top:9mm"><span class="num">10</span>Limites et pistes</h2>
  <div class="deux">
    <div>
      <h3>Limites connues</h3>
      <ul>
        <li><b>Population</b> : chinoise, 45 ans et plus. La transposition aux patients tunisiens n'est pas démontrée.</li>
        <li><b>Définition de l'événement</b> : un seul DFG &lt; 60 en 2015, sans confirmation à 3 mois.</li>
        <li><b>Albuminurie absente</b> de CHARLS : le modèle ne l'utilise pas, alors qu'elle prédit fortement la MRC (les règles la prennent en charge).</li>
        <li><b>Peu de cas</b> (252) et AUC modérée (0,76) : au seuil de 4 %, environ 9 alertes sur 10 concernent des patients qui ne développeront pas de MRC en 4 ans.</li>
        <li><b>Étalonnage</b> imparfait dans les cinquièmes intermédiaires.</li>
        <li><b>Diabète et HTA en oui / non</b> : leur équilibre (HbA1c, tension mesurée) n'entre pas dans le modèle.</li>
      </ul>
    </div>
    <div>
      <h3>Pistes</h3>
      <ul>
        <li>Valider puis recalibrer le modèle sur une cohorte tunisienne (hôpitaux, CNAM).</li>
        <li>Ajouter le RAC et l'HbA1c au modèle si une cohorte les fournit.</li>
        <li>Étude prospective en cabinet : taux de dépistage, délai d'adressage au néphrologue.</li>
        <li>Suivi de la performance dans le temps (dérive du modèle) à partir du journal des décisions.</li>
        <li>Mettre à jour les règles selon les recommandations KDIGO les plus récentes, sans toucher au code.</li>
      </ul>
    </div>
  </div>
</section>

<section class="chap">
  <h2><span class="num">A</span>Fichiers sources</h2>
  <table>
    <tr><th style="width:30%">Fichier</th><th>Rôle</th></tr>
    <tr><td class="mono">preparer_2011.py</td><td>Réunit les fichiers CHARLS 2011 ; calcule âge, diabète, HTA, DFG</td></tr>
    <tr><td class="mono">construire_cohorte.py</td><td>Relie 2011 et 2015 ; définit l'événement MRC</td></tr>
    <tr><td class="mono">entrainer_charls.py</td><td>Apprentissage, validation croisée, bootstrap, validation sur Tawam → modele_charls.json</td></tr>
    <tr><td class="mono">resume_charls.py</td><td>Statistiques agrégées et étalonnage pour l'onglet local</td></tr>
    <tr><td class="mono">src/modeleIA.js</td><td>Coefficients, seuils, calcul du risque et des contributions</td></tr>
    <tr><td class="mono">src/regles.json · src/moteur.js</td><td>Les 8 règles ; calcul des faits et exécution du moteur</td></tr>
    <tr><td class="mono">src/clinique.js</td><td>CKD-EPI 2021, KDIGO, KFRE, fréquence de suivi</td></tr>
    <tr><td class="mono">src/redaction.js · src/courrierPdf.js</td><td>Synthèse, courrier et annexe PDF</td></tr>
  </table>

  <h2 style="margin-top:9mm"><span class="num">B</span>Glossaire et références</h2>
  <div class="deux">
    <table>
      <tr><th>Terme</th><th>Signification (équivalent anglais)</th></tr>
      <tr><td>MRC</td><td>Maladie rénale chronique (CKD)</td></tr>
      <tr><td>DFG</td><td>Débit de filtration glomérulaire estimé (eGFR)</td></tr>
      <tr><td>RAC</td><td>Rapport albumine / créatinine urinaire (UACR)</td></tr>
      <tr><td>HTA</td><td>Hypertension artérielle</td></tr>
      <tr><td>AINS</td><td>Anti-inflammatoire non stéroïdien (NSAID)</td></tr>
      <tr><td>IEC · ARA2</td><td>Inhibiteur de l'enzyme de conversion (ACEi) · antagoniste de l'angiotensine II (ARB)</td></tr>
      <tr><td>iSGLT2</td><td>Inhibiteur du cotransporteur SGLT2 (SGLT2i)</td></tr>
      <tr><td>AUC</td><td>Aire sous la courbe ROC : probabilité qu'un malade ait un risque prédit plus haut qu'un non-malade</td></tr>
      <tr><td>Se · Sp · VPP</td><td>Sensibilité, spécificité, valeur prédictive positive (PPV)</td></tr>
      <tr><td>KDIGO</td><td>Kidney Disease: Improving Global Outcomes</td></tr>
      <tr><td>KFRE</td><td>Kidney Failure Risk Equation</td></tr>
      <tr><td>RLS</td><td>Row Level Security (sécurité au niveau des lignes)</td></tr>
    </table>
    <ol class="ref">
      <li>Zhao Y, Hu Y, Smith JP, Strauss J, Yang G. Cohort profile: the China Health and Retirement Longitudinal Study (CHARLS). <i>Int J Epidemiol</i> 2014;43:61-8.</li>
      <li>Al-Shamsi S, Regmi D, Govender RD. Chronic kidney disease in patients at high risk of cardiovascular disease in the United Arab Emirates: a population-based study. <i>PLOS ONE</i> 2018.</li>
      <li>Inker LA et al. New creatinine- and cystatin C-based equations to estimate GFR without race. <i>N Engl J Med</i> 2021;385:1737-49.</li>
      <li>KDIGO 2012 Clinical Practice Guideline for the Evaluation and Management of Chronic Kidney Disease. <i>Kidney Int Suppl</i> 2013;3:1-150.</li>
      <li>Tangri N et al. Multinational assessment of accuracy of equations for predicting risk of kidney failure. <i>JAMA</i> 2016;315:164-74.</li>
      <li>NICE NG203. Chronic kidney disease: assessment and management. 2021.</li>
    </ol>
  </div>
</section>
"""

COUVERTURE = """
<div class="couv">
  <svg class="rein" viewBox="0 0 32 32"><path d="M20 3c5 0 9 4.5 9 11s-4 15-10 15c-3.5 0-5-2-5-4.5 0-3 2.5-3.5 2.5-6.5S13 14 13 10.5C13 6 16 3 20 3z"/><circle cx="7" cy="16" r="3"/></svg>
  <div class="marque"><svg viewBox="0 0 32 32"><path d="M20 3c5 0 9 4.5 9 11s-4 15-10 15c-3.5 0-5-2-5-4.5 0-3 2.5-3.5 2.5-6.5S13 14 13 10.5C13 6 16 3 20 3z"/><circle cx="7" cy="16" r="3"/></svg>NéphroAlert</div>
  <div class="titre">
    <h1>Spécification de l'intelligence artificielle</h1>
    <p>Modèle prédictif, règles cliniques KDIGO, calculs de référence et rédaction automatique de la plateforme de prévention de la maladie rénale chronique.</p>
  </div>
  <div class="pied">
    <div><b>Mohamed Adem Jleli et Meriem Jlassi</b><span>Génie biologique et santé, ISTMT</span></div>
    <div><b>Travaux pratiques de santé numérique</b><span>Conception d'un projet innovant en santé numérique</span></div>
    <div><b>Version 1.0</b><span>28 novembre 2026</span></div>
  </div>
</div>
"""
CSS_COUV = POLICES + """
@page { size:A4; margin:0; }
html { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
body { margin:0; }
.couv { width:210mm; height:297mm; background:#062c3a; color:#fff; position:relative; overflow:hidden; font-family:'Plex', sans-serif; padding:22mm 20mm; display:flex; flex-direction:column; }
.rein { position:absolute; right:-38mm; top:52mm; width:190mm; height:190mm; fill:#0b4257; }
.marque { display:flex; align-items:center; gap:4mm; font-family:'Sora'; font-weight:700; font-size:16pt; position:relative; }
.marque svg { width:11mm; height:11mm; fill:#0fa697; }
.titre { margin-top:auto; margin-bottom:26mm; position:relative; max-width:135mm; }
.titre h1 { font-family:'Sora'; font-weight:700; font-size:38pt; line-height:1.08; letter-spacing:-.02em; margin:0 0 7mm; }
.titre p { font-size:12.5pt; line-height:1.5; color:#c5d8dc; margin:0; }
.pied { display:grid; grid-template-columns:1.2fr 1.3fr .8fr; gap:8mm; border-top:1px solid #1d5468; padding-top:6mm; position:relative; }
.pied b { display:block; font-size:9.5pt; font-weight:600; }
.pied span { font-size:8.8pt; color:#8fb0b7; }
"""

def page(css, corps):
    return f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>{css}</style></head><body>{corps}</body></html>'

(ICI / 'couverture.html').write_text(page(CSS_COUV, COUVERTURE), encoding='utf-8')
(ICI / 'corps.html').write_text(page(CSS, CORPS), encoding='utf-8')

PIED = """<div style="width:100%;font:7.5pt 'DejaVu Sans',sans-serif;color:#8a9da1;padding:0 18mm;display:flex;justify-content:space-between">
<span>NéphroAlert : spécification de l'intelligence artificielle</span><span></span></div>"""

with sync_playwright() as p:
    nav = p.chromium.launch()
    pg = nav.new_page()
    pg.goto(f'file://{ICI}/couverture.html'); pg.wait_for_timeout(400)
    pg.pdf(path=str(ICI / 'couv.pdf'), format='A4', print_background=True, prefer_css_page_size=True)
    pg.goto(f'file://{ICI}/corps.html'); pg.wait_for_timeout(400)
    pg.pdf(path=str(ICI / 'corps.pdf'), format='A4', print_background=True, display_header_footer=True,
           header_template='<span></span>', footer_template=PIED,
           margin={'top': '17mm', 'bottom': '18mm', 'left': '18mm', 'right': '18mm'})
    nav.close()

# Numéros de page du document entier (la couverture compte comme page 1, sans numéro)
import io
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
pages = list(PdfReader(str(ICI / 'couv.pdf')).pages) + list(PdfReader(str(ICI / 'corps.pdf')).pages)
total = len(pages)
w = PdfWriter()
for i, pge in enumerate(pages):
    if i > 0:
        tampon = io.BytesIO(); c = canvas.Canvas(tampon, pagesize=A4)
        c.setFont('Helvetica', 7.5); c.setFillColorRGB(0x8a/255, 0x9d/255, 0xa1/255)
        c.drawRightString(A4[0] - 18 * 72 / 25.4, 8.2 * 72 / 25.4, f'{i + 1} / {total}'); c.save()
        pge.merge_page(PdfReader(tampon).pages[0])
    w.add_page(pge)
w.add_metadata({'/Title': "NéphroAlert : spécification de l'intelligence artificielle", '/Author': 'Mohamed Adem Jleli, Meriem Jlassi'})
with open(ICI / 'NephroAlert_Specification_IA.pdf', 'wb') as f: w.write(f)
print('pages', len(w.pages))
