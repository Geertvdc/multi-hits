#!/usr/bin/env bash
# Run once by hand: lets GitHub Actions deploy to one Azure resource group, without a password.
#   infra/setup.sh "<name of your own subscription>"
# Needs `az login` and `gh auth login`. Safe to run again. See docs/hosting.md.
set -euo pipefail

subscription_name=${1:?Usage: infra/setup.sh "<name of your own subscription>"}
group=multi-hits
location=westeurope
identity=multi-hits-deploy
environment=azure

repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)

# Never fall back to the default subscription: that may be somebody else's.
matches=$(az account list --query '[].[name,id,tenantId]' --output tsv |
  awk -F '\t' -v name="$subscription_name" '$1 == name { print $2 "\t" $3 }')
if [ -z "$matches" ] || [ "$(wc -l <<<"$matches")" -ne 1 ]; then
  echo "Need exactly one subscription named \"$subscription_name\". Check: az account list --output table" >&2
  exit 1
fi
IFS=$'\t' read -r subscription tenant <<<"$matches"

cat <<TEXT
Subscription:  $subscription_name
Creates there: group $group ($location) and identity $identity, which may change only that group
On GitHub:     environment "$environment" in $repo (branch main only), three secrets,
               and the variable DEPLOY_TO_AZURE=true
TEXT
read -r -p "Continue? [y/N] " answer
[[ $answer == [yY] ]] || exit 1

azure() { az "$@" --subscription "$subscription" --only-show-errors; }

for provider in Microsoft.App Microsoft.ManagedIdentity; do
  azure provider register --namespace "$provider" --wait
done
azure group create --name "$group" --location "$location" --output none
azure identity create --name "$identity" --resource-group "$group" --location "$location" --output none
client=$(azure identity show --name "$identity" --resource-group "$group" --query clientId --output tsv)
principal=$(azure identity show --name "$identity" --resource-group "$group" --query principalId --output tsv)

# GitHub decides per repository how it names itself; newer ones include fixed numbers.
prefix=$(gh api "repos/$repo/actions/oidc/customization/sub" --jq '.sub_claim_prefix // empty')
azure identity federated-credential create --name github --identity-name "$identity" \
  --resource-group "$group" --issuer https://token.actions.githubusercontent.com \
  --audiences api://AzureADTokenExchange \
  --subject "${prefix:-repo:$repo}:environment:$environment" --output none

azure role assignment create --role Contributor --assignee-object-id "$principal" \
  --assignee-principal-type ServicePrincipal \
  --scope "/subscriptions/$subscription/resourceGroups/$group" --output none

gh api --method PUT "repos/$repo/environments/$environment" --silent --input - <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
policies="repos/$repo/environments/$environment/deployment-branch-policies"
if ! gh api "$policies" --jq '.branch_policies[].name' | grep -qx main; then
  gh api --method POST "$policies" --field name=main --silent
fi

gh secret set AZURE_CLIENT_ID --repo "$repo" --env "$environment" --body "$client"
gh secret set AZURE_TENANT_ID --repo "$repo" --env "$environment" --body "$tenant"
gh secret set AZURE_SUBSCRIPTION_ID --repo "$repo" --env "$environment" --body "$subscription"
gh variable set DEPLOY_TO_AZURE --repo "$repo" --body true

echo "Done. Start the first deployment with: gh workflow run deploy.yml"
