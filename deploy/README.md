# Déploiement Kubernetes

Même principe que revisions-cm2 : Traefik + Gateway API (`ingress/traefik-gateway`), certificats cert-manager `letsencrypt-prod`.
Recette : https://quete-rec.mous.ovh, alias https://lgds-rec.mous.ovh (image `:develop`, mise à jour automatique par le CronJob `image-updater`).
Production : https://quete.mous.ovh (image `:main`), alias https://lgds.mous.ovh : même serveur et mêmes comptes, mais connexion à refaire sur chaque adresse (cookie propre à chaque nom). Son entrée de Gateway est dans `gateway-listener-lgds-patch.json`, à appliquer une seule fois.

## Première installation (recette ; pour la production, `NS=quete-cm2` et les fichiers de `deploy/`)
```bash
NS=quete-cm2-rec
kubectl get gateway traefik-gateway -n ingress -o yaml > gateway-backup-$(date +%Y%m%d-%H%M%S).yaml
kubectl create ns $NS
kubectl create secret generic quete-cm2 -n $NS --from-literal=SIGNUP_CODE="$(openssl rand -hex 6)"
kubectl apply -f deploy/recette/app.yaml
# une seule fois : le patch ajoute l'entrée à chaque exécution
kubectl patch gateway traefik-gateway -n ingress --type=json --patch-file deploy/recette/gateway-listener-patch.json
```
Lire le code d'inscription : `kubectl get secret quete-cm2 -n $NS -o jsonpath='{.data.SIGNUP_CODE}' | base64 -d`

## Mise à jour de la production
```bash
kubectl exec -n quete-cm2 deploy/quete-cm2 -- node scripts/sauvegarde.mjs
kubectl rollout restart deploy/quete-cm2 -n quete-cm2 && kubectl rollout status deploy/quete-cm2 -n quete-cm2
```

## Données
SQLite sur le volume `quete-data` (LINSTOR, 2 copies). Copie quotidienne dans `/data/sauvegardes`, 14 gardées. Elle est dans le **même volume** : elle protège d'une erreur dans la base, pas de la perte du volume.
Supprimer le namespace supprime les données.

Restauration : arrêter le serveur (`kubectl scale --replicas=0`), remplacer `/data/quete.db` par la copie depuis un pod temporaire, supprimer `quete.db-wal` et `quete.db-shm`, puis relancer.
