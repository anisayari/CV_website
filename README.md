# CV historique d’Anis Ayari

Première publication en décembre 2017, avec des dates de formation allant jusqu’en 2018. Ce document n’est pas le profil professionnel actuel : consulter [anisayari.com](https://anisayari.com/).

Ouvrir `app/index.html` hors ligne. Les images responsives et les originaux se trouvent dans `app/images`. Le paquet n’inclut que les variantes référencées. Vérifier les droits des illustrations et le contenu du CV avant toute republication. Contrôler aussi les images à 320 et 390 px, les liens et l’aperçu A4.

## Paquet statique

Avec Node 22.17 ou plus récent : `node --test export.test.cjs`, puis `node export.cjs`. Seuls les chemins de `public-files.json` sont copiés sous `public-site/`. Une entrée inattendue dans la sortie bloque la préparation, sans effacement. La configuration d’hébergement utilise uniquement ce dossier. Aucune publication automatique.

Lancer un seul export à la fois, avec le droit d’écrire dans le dossier parent. Les fichiers identiques restent en place. Les remplacements sont préparés à côté du site et une erreur déclenche la restauration des fichiers déjà remplacés. Si cette restauration échoue, l’erreur indique le dossier contenant les anciennes copies dans `previous/`. Vérifier ces fichiers avant toute publication. Une interruption brutale du processus demande aussi une vérification manuelle.

Pour vérifier la lecture sur mobile, régler le texte à 100 % puis 200 % dans une fenêtre de 320 à 390 px. Contrôler que les colonnes reviennent à la ligne sans défilement horizontal et que les liens successifs dans les descriptions peuvent être sélectionnés séparément.
