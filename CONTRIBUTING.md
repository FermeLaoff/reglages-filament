# Contribuer

- **Tester un preset** : ouvrez un ticket « Rapport de test d'impression ». C'est la contribution la plus utile.
- **Ajouter un filament** : un fichier JSON dans `src/data/filaments/` (modèle : `polymaker-polyflex-tpu95.json`), avec la source des données.
- **Ajouter une imprimante** : une ligne dans `PRINTERS` de `tools/import_orca_printers.py`, puis relancez le script.
- Avant toute proposition : `npm test` doit passer.

Les contributions sont publiées sous licence AGPL-3.0, comme le reste du projet.
