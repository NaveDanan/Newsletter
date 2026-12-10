# Kubernetes Deployment

This project ships a Helm chart for the single-container image that serves both:

- the frontend on port `8080`
- PocketBase and the PocketBase UI on port `8090`

The chart is in `helm/newsletter`.

## Important Constraint

Helm deploys a prebuilt container image. The Docker build compiles the pinned PocketBase release.

Build and push the image first, then point the chart to that image:

```bash
docker build -t registry.example.com/newsletter:2026.04.12 .
docker push registry.example.com/newsletter:2026.04.12
```

## Chart Files

- `helm/newsletter/values.yaml`: base chart values
- `helm/newsletter/values.dev.example.yaml`: example for local ingress-based dev clusters
- `helm/newsletter/values.production.example.yaml`: example for production-style deployment

Image values are split as follows:

- `image.registry`: optional registry host, for example `ghcr.io` or `registry.example.com`
- `image.repository`: repository path inside that registry, for example `example/newsletter` or `newsletter`
- `image.tag`: image tag

## Credentials

The chart supports two modes:

1. Inline values in `values.yaml` or an override file.
2. An existing Kubernetes secret referenced by `credentials.existingSecret`.

The secret keys expected by the chart are:

- `POCKETBASE_SUPERUSER_EMAIL`
- `POCKETBASE_SUPERUSER_PASSWORD`
- `POCKETBASE_ADMIN_EMAIL`
- `POCKETBASE_ADMIN_PASSWORD`
- `POCKETBASE_SMTP_USERNAME`
- `POCKETBASE_SMTP_PASSWORD`
- `POCKETBASE_SSO_OIDC_CLIENT_SECRET`

The example below assumes the namespace already exists and is mainly for manual Helm installs.
If you deploy with ArgoCD and enable namespace auto-creation, either let the chart create the secret from `credentials.*` values, or sync a Secret or ExternalSecret manifest into the same namespace.

Example:

```bash
kubectl create namespace newsletter

kubectl create secret generic newsletter-pocketbase-env \
  --namespace newsletter \
  --from-literal=POCKETBASE_SUPERUSER_EMAIL=superuser@example.com \
  --from-literal=POCKETBASE_SUPERUSER_PASSWORD=change-this-password \
  --from-literal=POCKETBASE_ADMIN_EMAIL=admin@example.com \
  --from-literal=POCKETBASE_ADMIN_PASSWORD=change-this-password \
  --from-literal=POCKETBASE_SMTP_USERNAME=smtp-user \
  --from-literal=POCKETBASE_SMTP_PASSWORD=smtp-password \
  --from-literal=POCKETBASE_SSO_OIDC_CLIENT_SECRET=oidc-client-secret
```

## Install

Development-style install:

```bash
helm upgrade --install newsletter ./helm/newsletter \
  --namespace newsletter \
  --create-namespace \
  -f ./helm/newsletter/values.dev.example.yaml \
  --set image.registry=ghcr.io \
  --set image.repository=example/newsletter \
  --set image.tag=dev
```

Production-style install:

```bash
helm upgrade --install newsletter ./helm/newsletter \
  --namespace newsletter \
  --create-namespace \
  -f ./helm/newsletter/values.production.example.yaml \
  --set image.registry=registry.example.com \
  --set image.repository=newsletter \
  --set image.tag=2026.04.12
```

## ArgoCD

If you deploy this chart with ArgoCD and want ArgoCD to create the namespace automatically, set the destination namespace on the Application and add `CreateNamespace=true` under `spec.syncPolicy.syncOptions`.

A complete example Application manifest is available in `docs/argocd-application.example.yaml`.

Important detail: `CreateNamespace=true` only creates the namespace. If your chart values use `credentials.existingSecret`, that secret still needs to be created declaratively in the target namespace.

## Persistent Artifactory CA trust

When the Newsletter pod cannot verify Artifactory's certificate, use the guided setup on a workstation that can access the affected cluster:

```bash
bash scripts/artifactory-ca-wizard.sh
```

Requirements: Bash, kubectl, Helm 3, OpenSSL, and Python 3 with PyYAML (for example the Linux `python3-yaml` package). Use the updated chart shipped with the wizard.

The wizard selects the context, namespace and Deployment; validates PEM or DER CA certificates from `.pem`/`.crt` files; combines and deduplicates them; and saves the public bundle under `artifactoryCa.bundle` in the existing values file used for this cluster. It preserves other values, backs up the file, renders a private review plan, and checks that the current image and data volume/mount are retained before asking to apply. No Artifactory credentials are requested.

Helm manages the CA ConfigMap, read-only pod mount and `NODE_EXTRA_CA_CERTS`. A checksum annotation restarts the pod when the certificate bundle changes. Continue using the updated chart and the same values file when changing the image version; the CA survives those upgrades without being installed on individual cluster nodes. Avoid a duplicate `NODE_EXTRA_CA_CERTS` entry in `extraEnv`, since the chart sets it automatically when a bundle is supplied.

For a Helm-managed release the wizard applies the reviewed chart configuration. For ArgoCD it prepares the values file and guides you to publish the updated chart and values through your existing GitOps workflow, then verifies the installed bundle and TLS. It does not push Git changes or sync ArgoCD for you.

The `.newsletter-ca-wizard.env` state file contains public selections only. The generated `newsletter-ca-setup.*` directories contain the backup and rendered deployment values, which may include existing credentials: keep them private and outside Git. The wizard checks TLS without authentication; retry the import afterward to verify repository permissions.

## Mail and Reset Links

Set both public URLs in your values file:

```yaml
env:
  appPublicUrl: https://newsletter.example.com
  pocketbasePublicUrl: https://pb.example.com
```

- `appPublicUrl` is used for newsletter article links and the frontend password-reset page.
- `pocketbasePublicUrl` is written into PocketBase mail settings and other PocketBase-generated URLs.

SMTP settings are exposed directly in chart values, while the SMTP username and password stay in the Kubernetes secret.
For local/dev SMTP servers with self-signed certificates, set `env.pocketbaseSmtpInsecureSkipVerify: true`; keep it `false` in production.

## SSO / OIDC

The chart can synchronize PocketBase's OIDC provider at startup. Use one Keycloak realm issuer URL and keep the client secret in the existing Secret under `POCKETBASE_SSO_OIDC_CLIENT_SECRET`.

```yaml
env:
  newsletterSsoAutoLogin: true
  pocketbaseSsoOidcEnabled: true
  pocketbaseSsoOidcProviderName: oidc
  pocketbaseSsoOidcIssuerUrl: https://keycloak.example.com/realms/company
  pocketbaseSsoOidcClientId: newsletter
  pocketbaseSsoOidcPkce: true
  pocketbaseSsoOidcAutoRegister: true
```

Register the exact public frontend callback in Keycloak:

```text
https://newsletter.example.com/sso-callback
```

Background SSO uses an existing Keycloak session without showing a login page. Manual login remains available at `/sign-in?manual=1`. New SSO users are assigned viewer access on the server. See [the OIDC guide](oidc-login.md) for callback settings, browser-cookie behavior, registration controls, and logout semantics.

## Port Forwarding

If you do not enable ingress, access the app locally with:

```bash
kubectl port-forward svc/newsletter 8080:80 8090:8090 -n newsletter
```

Then open:

- frontend: `http://127.0.0.1:8080`
- PocketBase UI: `http://127.0.0.1:8090/_/`

## Persistence

The chart mounts `/pb_data` from a PVC.

For Longhorn, add `-f ./helm/newsletter/values.longhorn.yaml` after your environment values. This selects a 20Gi `ReadWriteOnce` volume and keeps one PocketBase replica with `Recreate`. See [Longhorn setup and migration](longhorn.md) for the one-time cluster installation, ArgoCD configuration and moving existing NFS data. The application image needs no changes. An existing claim must be migrated separately.

By default it creates a new PVC. If you already have one, set:

```yaml
persistence:
  enabled: true
  existingClaim: newsletter-pb-data
```

## Safe Startup

The container startup is non-destructive by default.

Keep this disabled for existing data:

```yaml
env:
  pocketbaseRecreateCollections: false
```

Only set it to `true` if you explicitly want startup to drop and recreate the app collections.

## Upgrade and Roll Back PocketBase

The image starts PocketBase 0.40.6 and upgrades the database on startup. For an existing installation, complete these steps before changing the image tag or syncing ArgoCD.

1. Pause user writes and scheduled jobs. Record the current image digest, Helm values, and PVC.
2. Use the current PocketBase admin UI under **Settings → Backups** to create and download a backup. Store it outside the cluster, verify its checksum after transfer, and test restoring it with the previous image on a separate PVC. Back up external file storage separately if configured.
3. Keep the backup until the upgraded instance passes its checks. For MMEMS, the existing upgrade wizard creates the backup, copies it off the cluster, and verifies its checksum. [MMEMS deployment guide](../deploy/mmems/README.md)

To roll back across PocketBase versions, stop the upgraded instance and preserve its PVC. Mount an empty PVC in a maintenance pod and extract the verified backup ZIP into the root of that volume so `data.db` sits directly under the mount. Once extraction finishes, stop the maintenance pod and point the deployment at the previous image and the restored PVC. Verify the restored records and uploads before reopening writes. If the upgraded instance already accepted writes, preserve and reconcile them before switching traffic.

### Post-Deploy Application Migration

When updating an existing ArgoCD deployment, keep `env.pocketbaseRecreateCollections: false`.
After the backup is verified and the new pod is running, execute the idempotent migration once against the live pod:

```bash
kubectl exec -n newsletter deploy/newsletter -- node /app/scripts/migrate-pocketbase-data.mjs
```

For a read-only check before applying changes:

```bash
kubectl exec -n newsletter deploy/newsletter -- node /app/scripts/migrate-pocketbase-data.mjs --dry-run
```

The migration syncs additive PocketBase schema changes, applies the same users fields and access rules as the startup users-schema sync (including the admin-only `role` and `featuredWriter` locks), backfills missing user locales to `he`, preserves existing records, and creates the disabled newsletter digest schedule row if it does not already exist.
