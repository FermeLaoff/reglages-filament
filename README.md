# Réglages filament

Presets filament + processus cohérents pour Anycubic Slicer Next et OrcaSlicer.

**En ligne : https://fermelaoff.github.io/reglages-filament/**

Génère un couple **preset filament + preset processus** adapté au matériau, pour éviter par exemple
d'imprimer un TPU avec le processus « Standard » réglé pour du PLA rapide.

**État : étapes 1 à 3 livrées (moteur, interface, export) + mode débutant.**

Deux modes : **Simple** (par défaut : 3 questions, deux fichiers à télécharger, check-list, réglages clés expliqués) et **Expert** (les 140 réglages modifiables).

Application 100 % locale : aucun compte, aucun serveur, presets enregistrés dans le navigateur.

## Déploiement

Chaque push sur `main` lance les tests, construit le fichier unique et le publie sur GitHub Pages
(`.github/workflows/deploy.yml`). Dans les réglages du dépôt : Settings → Pages → Source : GitHub Actions.

## Lancer l'application

- **Sans rien installer** : ouvrir `Reglages-filament.html` (ou `dist/index.html` après un build) par double-clic.
  Tout est dans ce seul fichier, il fonctionne hors ligne.
- **En développement** : `npm install` puis `npm run dev` (rechargement à chaud sur http://localhost:5173).
- **Reconstruire le fichier unique** : `npm run build` → `dist/index.html`.

## Tester le moteur

```bash
npm install
npm test                 # 342 tests (règles métier, données, validation, comparaison)
npm run demo             # TPU95 Polymaker + Kobra S1, équilibré, 0,20 mm : tous les réglages dans le terminal
npm run demo -- generic-petg solidite 0.16
npm run demo -- polymaker-polyflex-tpu95 equilibre 0.2 ace     # avec ACE Pro → alerte rouge
npm run typecheck
```

Filaments disponibles pour la démo : `polymaker-polyflex-tpu95`, `generic-pla`, `generic-petg`,
`generic-tpu-95a`, `generic-abs`, `generic-asa`, `generic-pa`, `generic-pc`.
Objectifs : `equilibre`, `solidite`, `flexibilite`, `detail`, `rapidite`, `etancheite`.

## Architecture

```
src/
  data/                        ← données JSON, extensibles sans toucher au code
    materials/*.json           valeurs génériques par matière (plages, débit, rétraction, ventilation,
                               accélérations, séchage, enceinte, profils de dureté TPU)
    filaments/*.json           filaments du commerce (données fabricant + source + confiance)
    printers/*.json            imprimantes (buse, extrudeur, enceinte, ACE, limites, noms Orca)
    objectives.json            6 objectifs de pièce
    slicer-params.json         catalogue : clé interne Orca → onglet, section, libellé FR, unité, options
    reference/                 profil « 0.20mm Standard » Kobra S1 + exemples exportés de ton slicer
    index.ts                   chargement automatique de tous les JSON
  engine/                      ← TypeScript pur, aucune dépendance à l'interface
    resolve.ts                 fusion saisie > base filament > profil de dureté > matière, avec provenance
    rules/filament.ts          températures, débit, ventilation, rétraction, Pressure Advance
    rules/quality.ts           couches, largeurs, couture, précision, lissage, parois, ponts, surplombs
    rules/strength.ts          parois, coques, remplissage
    rules/speed.ts             vitesses (règle centrale), accélérations, jerk
    rules/supports.ts, others.ts
    volumetric.ts              plafond de débit volumique + formule affichée
    warnings.ts                avertissements de contexte (ACE Pro, séchage, colle, enceinte, buse…)
    validate.ts                validation des valeurs (sert aussi aux modifications manuelles en direct)
    compare.ts                 comparaison avec le processus Standard
    generate.ts                point d'entrée : generate(), applyEdit()
  export/orca.ts               presets .json au format du slicer
  export/markdown.ts           fiche Markdown et résumé
  ui/simple/                   mode débutant (parcours, textes simples)
  ui/                          interface React (formulaire, onglets, jauges, comparaison, stockage local)
  App.tsx, main.tsx, styles.css
tests/                         Vitest
tools/                         scripts Python d'extraction des libellés FR depuis les sources du slicer
scripts/demo.ts                démo terminal
```

### Règle centrale des vitesses

Chaque vitesse d'extrusion = `min(cible matière × objectif, vitesse max fabricant, plafond débit, vitesse max machine)`,
arrondie à l'entier inférieur, avec :

```
plafond débit = débit volumique max ÷ (hauteur de couche × largeur de ligne)
TPU 95A, 0,20 mm, ligne 0,45 : 3,5 ÷ (0,2 × 0,45) ≈ 38,9 mm/s
```

Quand le débit plafonne tout, la paroi extérieure reste plus lente que l'intérieure (même rapport
que les cibles). Les déplacements à vide ne sont pas concernés (rien n'est extrudé).

### Provenance des valeurs

Chaque réglage porte une source (`fabricant`, `base`, `calcul`, `reference`, `estimation`, `machine`,
`manuel`) et un niveau de confiance. Une valeur qui ne vient pas du fabricant n'est jamais marquée
« fabricant ». Le débit volumique max est toujours une valeur de base (les fabricants le donnent rarement).

### Ajouter des données

- **Filament** : copier `src/data/filaments/polymaker-polyflex-tpu95.json`, changer `id`, `brand`, `model`,
  `material` et les données `manufacturer` (toutes optionnelles).
- **Matière** : copier un fichier de `src/data/materials/` (et ajouter l'identifiant au type `MaterialId`).
- **Imprimante** : copier `src/data/printers/anycubic-kobra-s1.json`. Pour la comparaison avant/après,
  ajouter son profil Standard dans `reference/` et dans `referenceProcesses` (`src/data/index.ts`).

## Importer les presets dans Anycubic Slicer Next

1. À l'étape Résultat, « Télécharger les deux presets » (un .json filament + un .json processus).
2. Dans le slicer : **Fichier → Importer → Importer des Configs**, sélectionner les deux fichiers.
3. Choisir l'imprimante « Anycubic Kobra S1 0.4 nozzle », puis sélectionner **les deux** presets
   (filament et processus) dans les presets utilisateur.

Autres exports : fiche Markdown, impression / PDF (fiche complète mise en page pour l'impression),
résumé court copié dans le presse-papiers.

### Comment sont construits les fichiers exportés

- Ils héritent d'un profil système Anycubic (`inherits`) : seuls nos réglages sont écrits, le reste
  (G-code de filament, etc.) vient du parent, exactement comme un preset créé dans le slicer.
  Parents : `Anycubic <PLA|PETG|TPU|ABS|ASA> @Anycubic Kobra S1 0.4 nozzle` (le nom ASA est confirmé par
  ton preset « essai asa »), `0.20mm Standard @Anycubic Kobra S1 0.4 nozzle` pour le processus.
- PA et PC : pas de profil Kobra S1 chez Anycubic, le parent est `Anycubic Generic PA` / `Anycubic Generic PC`
  avec `compatible_printers` forcé sur la Kobra S1. **À vérifier à l'import** (hypothèse non testée sur ton slicer).
- Températures et ventilation écrites aussi dans les variantes `_BRASS` et `_HS` ; température de plateau
  écrite pour tous les types de plateau.
- Les tests vérifient que chaque clé exportée existe dans tes exports réels (filament) ou dans le Standard
  (processus), avec le même type de valeur.

## Format Anycubic Slicer Next — ce que tes exports ont confirmé

Analysé sur tes fichiers (slicer 2.0.0.7, presets version 1.3.2604–1.3.2611) :

- Preset **filament** : toutes les valeurs sont des **tableaux de chaînes** (`"nozzle_temperature": ["220"]`).
- Preset **processus** : valeurs en **chaînes** (`"layer_height": "0.2"`), booléens `"0"`/`"1"`, pourcentages `"15%"`.
- Preset utilisateur : `"from": "User"`, `"inherits"` = nom du profil système parent, ne contient que les
  différences ; `name`, `filament_settings_id` / `print_settings_id`, `is_custom_defined: "0"`, `version`.
- `"nil"` dans un preset filament = « utiliser la valeur de l'imprimante ».
- **Spécifique Anycubic** : variantes par type de buse `_BRASS` / `_HS` (`nozzle_temperature_BRASS`,
  `fan_max_speed_HS`, `slow_down_layer_time_BRASS`…). Tes modifications portent sur `_BRASS` → l'export
  écrira la clé de base et les deux variantes.
- Paquet `.anycubic_printer` = zip contenant `bundle_structure.json` + dossiers `printer/`, `filament/`, `process/`.
- La clé « Éviter de traverser les parois » est **`reduce_crossing_wall`** (`avoid_crossing_wall` n'existe pas).

## Hypothèses et sources

- Profil « 0.20mm Standard @Anycubic Kobra S1 0.4 nozzle » : dépôt public `ANYCUBIC-3D/AnycubicSlicerNext`
  (février 2026). Ta version est plus récente : quelques valeurs ont pu changer.
- Libellés FR : extraits de `PrintConfig.cpp` + `OrcaSlicer_fr.po` du même dépôt. Quelques libellés sont
  précisés (ex. « Couche initiale » → section « Température d'impression – Buse »).
- Valeurs génériques des matières : synthèse de fiches fabricants courantes et des profils système Anycubic.
  Confiance « moyenne » (PLA vitesse max : « faible », très variable selon le PLA).


## Licence

Projet open source sous licence **GNU AGPL-3.0 ou ultérieure** (fichier `LICENSE`), la même famille de
licence que les données qu'il réutilise :
- profils processus Standard et noms de profils système : OrcaSlicer et Anycubic Slicer Next (AGPL-3.0) ;
- libellés français : fichiers de traduction d'Anycubic Slicer Next (AGPL-3.0).

Toute personne qui utilise l'application, y compris en ligne, doit pouvoir obtenir son code source.

## Imprimantes

Kobra S1 (relevée sur les exports de l'utilisateur) + 6 imprimantes importées des profils OrcaSlicer :
Bambu Lab A1 et P1S, Creality K1C et Ender-3 V3, Prusa MK4, Elegoo Centauri Carbon.

Pour en ajouter : compléter la liste `PRINTERS` de `tools/import_orca_printers.py` puis lancer
`python3 tools/import_orca_printers.py <OrcaSlicer>/resources/profiles` (dépôt OrcaSlicer cloné).
Le script résout les héritages, écrit la fiche imprimante, le processus Standard de référence
(valeurs absentes des profils = valeurs par défaut de PrintConfig.cpp) et les profils filament parents.
Les presets de ces imprimantes sont exportés pour **OrcaSlicer**.
