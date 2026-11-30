# preparer_2011.py : construit la table de départ (vague 2011) de CHARLS
# Une ligne par participant : âge, sexe, diabète, HTA, HbA1c, créatinine, DFG, tension.
# Entrée : les 4 fichiers Stata de 2011 dans raw2011/   Sortie : base_2011.csv
import numpy as np
import pandas as pd
import pyreadstat

lire = lambda f, cols: pyreadstat.read_dta(f'raw2011/{f}', usecols=cols)[0]

sang = lire('Blood_20140429.dta', ['ID', 'newcrea', 'cystatinc', 'newhba1c', 'newglu', 'qc1_va003'])
tension = lire('biomarkers.dta', ['ID', 'qa003', 'qa004', 'qa007', 'qa008', 'qa011', 'qa012'])
demo = lire('demographic_background.dta', ['ID', 'rgender', 'ba002_1'])
sante = lire('health_status_and_functioning.dta', ['ID', 'da007_1_', 'da007_3_', 'da007_9_'])

# 1. On réunit les 4 fichiers par l'identifiant du participant (ID)
df = sang.merge(demo, on='ID', how='left').merge(tension, on='ID', how='left').merge(sante, on='ID', how='left')

# 2. Variables simples
# Les tensions impossibles (codes 993, 999… = mesure refusée ou manquante) deviennent des valeurs manquantes
for c in ['qa003', 'qa007', 'qa011']: df.loc[(df[c] < 60) | (df[c] > 260), c] = np.nan
for c in ['qa004', 'qa008', 'qa012']: df.loc[(df[c] < 30) | (df[c] > 160), c] = np.nan
df['age'] = 2011 - df['ba002_1']
df['homme'] = (df['rgender'] == 1).astype(int)
df['systolique'] = df[['qa003', 'qa007', 'qa011']].mean(axis=1)    # moyenne des 3 mesures
df['diastolique'] = df[['qa004', 'qa008', 'qa012']].mean(axis=1)

# 3. DFG par CKD-EPI 2021 (créatinine en mg/dL, sans coefficient ethnique)
def ckd_epi_2021(scr, age, homme):
    k = np.where(homme == 1, 0.9, 0.7)
    a = np.where(homme == 1, -0.302, -0.241)
    return 142 * np.minimum(scr / k, 1) ** a * np.maximum(scr / k, 1) ** -1.200 * 0.9938 ** age * np.where(homme == 1, 1, 1.012)
df['dfg'] = ckd_epi_2021(df['newcrea'], df['age'], df['homme'])

# 4. Diabète et HTA : déclarés OU mesurés (définitions habituelles des études CHARLS)
a_jeun = df['qc1_va003'] == 1
df['diabete'] = ((df['da007_3_'] == 1) | (df['newhba1c'] >= 6.5) | (a_jeun & (df['newglu'] >= 126))).astype(int)
df['hta'] = ((df['da007_1_'] == 1) | (df['systolique'] >= 140) | (df['diastolique'] >= 90)).astype(int)
df['rein_declare'] = (df['da007_9_'] == 1).astype(int)

garder = ['ID', 'age', 'homme', 'diabete', 'hta', 'rein_declare', 'newhba1c', 'newcrea', 'cystatinc', 'dfg', 'systolique', 'diastolique']
base = df[garder].rename(columns={'newhba1c': 'hba1c', 'newcrea': 'creatinine'})
base.to_csv('base_2011.csv', index=False)

# 5. Bilan : combien de participants sont utilisables pour PRÉDIRE l'apparition d'une MRC ?
complet = base.dropna(subset=['age', 'creatinine', 'systolique'])
print(f"Participants avec prise de sang 2011 : {len(base)}")
print(f"  avec âge, créatinine et tension     : {len(complet)}")
print(f"  dont âge >= 45 ans                  : {(complet.age >= 45).sum()}")
sains = complet[(complet.age >= 45) & (complet.dfg >= 60)]
print(f"  dont DFG >= 60 (rein encore normal) : {len(sains)}  <- population à suivre jusqu'en 2015")
print(f"  MRC déjà présente en 2011 (DFG < 60): {(complet[complet.age >= 45].dfg < 60).sum()}")
print(f"  diabétiques : {sains.diabete.mean():.0%}   hypertendus : {sains.hta.mean():.0%}")
print(sains[['age', 'dfg', 'hba1c', 'systolique']].describe().round(1).T[['count', 'mean', '50%', 'min', 'max']])
# NB : relire ce CSV avec dtype={'ID': str}, sinon le zéro de tête de l'identifiant disparaît
