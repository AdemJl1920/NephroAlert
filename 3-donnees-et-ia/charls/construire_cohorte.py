# construire_cohorte.py : relie 2011 et 2015 pour savoir qui a développé une MRC
# Entrée : base_2011.csv (preparer_2011.py) + raw2015/Blood.dta    Sortie : cohorte_charls.csv
import numpy as np
import pandas as pd
import pyreadstat

base = pd.read_csv('base_2011.csv', dtype={'ID': str})
sang15 = pyreadstat.read_dta('raw2015/Blood.dta', usecols=['ID', 'bl_crea'])[0]

# 1. Les identifiants ont changé après 2011 : on insère un "0" après les 9 chiffres du ménage
#    (règle donnée dans la note de version de 2013). 01010410101 devient 010104101001
base['ID15'] = base['ID'].str[:9] + '0' + base['ID'].str[9:]

# 2. Population de départ : 45 ans et plus, rein encore normal en 2011, données complètes
depart = base[(base.age >= 45) & (base.dfg >= 60)].dropna(subset=['creatinine', 'systolique'])

# 3. On garde ceux qui ont refait une prise de sang en 2015
c = depart.merge(sang15.rename(columns={'ID': 'ID15', 'bl_crea': 'creatinine_2015'}), on='ID15', how='inner')
c = c.dropna(subset=['creatinine_2015'])

# 4. DFG 2015 (même formule CKD-EPI 2021, âge + 4 ans) et événement : DFG passé sous 60
def ckd_epi_2021(scr, age, homme):
    k = np.where(homme == 1, 0.9, 0.7)
    a = np.where(homme == 1, -0.302, -0.241)
    return 142 * np.minimum(scr / k, 1) ** a * np.maximum(scr / k, 1) ** -1.200 * 0.9938 ** age * np.where(homme == 1, 1, 1.012)
c['dfg_2015'] = ckd_epi_2021(c['creatinine_2015'], c['age'] + 4, c['homme'])
c['mrc'] = (c['dfg_2015'] < 60).astype(int)

c.drop(columns=['ID15']).to_csv('cohorte_charls.csv', index=False)

print(f"Rein normal en 2011 (>= 45 ans)        : {len(depart)}")
print(f"  revus avec prise de sang en 2015     : {len(c)} ({len(c) / len(depart):.0%})")
print(f"  MRC apparue entre 2011 et 2015       : {c.mrc.sum()} ({c.mrc.mean():.1%})")
for nom, groupe in [('diabétiques', c[c.diabete == 1]), ('hypertendus', c[c.hta == 1]), ('ni l\'un ni l\'autre', c[(c.diabete == 0) & (c.hta == 0)])]:
    print(f"  chez les {nom:<18}: {groupe.mrc.sum()} cas sur {len(groupe)} ({groupe.mrc.mean():.1%})")
print(f"Médiane de créatinine, mêmes personnes : {c.creatinine.median():.3f} (2011) -> {c.creatinine_2015.median():.3f} mg/dL (2015)")
