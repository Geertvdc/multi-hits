# Put the game online

Runs the party server and the web version in **Azure Container Apps**, so friends can join over 4G
without being on the same Wi-Fi. The game works the same as with `pnpm party`.

**Online since 28 December 2026.** Every mode was played to the end there in seven browsers, but not
yet with real phones. See the [limits](PLAN.md) of this prototype. Anyone with the address can open
the game and start a room.

## How it works

After every merge to `main` that changes more than documentation,
[deploy.yml](../.github/workflows/deploy.yml):

1. builds the image from the `Dockerfile` and checks that it serves the game;
2. publishes it in the GitHub container registry;
3. updates Azure as described in [main.bicep](../infra/main.bicep), and checks that the new version runs.

Step 3 only happens while the repository variable `DEPLOY_TO_AZURE` is `true`.

## Choices

- **Exactly one copy of the server, always on.** Rooms live in memory. A second copy would not know
  the rooms of the first, and scaling to zero ends every game.
- **Regular Container Apps, not Express.** An
  [open report](https://github.com/microsoft/vscode-azurecontainerapps/issues/1176) says Express can
  stop the app although a minimum is set, and its
  [documentation](https://learn.microsoft.com/en-us/azure/container-apps/express-overview) does not
  mention WebSockets. The [regular version](https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview)
  supports them.
- **A public image.** Azure can read it without a password. It holds nothing that is not already in
  this public repository; `.dockerignore` keeps local settings out.
- **No Azure password in GitHub.** GitHub signs in as an identity that may only change the group
  `multi-hits`, and only from the branch `main`.
- **The address is not in the logs.** The logs of a public repository are public too.

## Costs

Checked on 28 December 2026 for West Europe. The
[free amount](https://learn.microsoft.com/en-us/azure/container-apps/billing) covers about 8 days
always on per subscription per month, if nothing else there uses it. Delete everything after the
party.

## Set it up once

1. Merge the pipeline to `main` and wait until the first image is published.
2. Check that the image is public. Ours was from the start. If not: on GitHub, open the package
   `multi-hits`, then **Package settings** and **Change visibility**. This cannot be undone.
3. Sign in to Azure:

   ```bash
   az login
   ```

4. Connect GitHub to Azure, in a subscription the owner chose. The script shows what it will create
   and asks before it starts.

   ```bash
   infra/setup.sh "<name of the subscription>"
   ```

5. Start the first deployment:

   ```bash
   gh workflow run deploy.yml
   ```

## Get the address

Friends open it in their browser; the host enters it in the app's settings, starting with `https://`.

```bash
az containerapp show --subscription "<name of the subscription>" --name multi-hits --resource-group multi-hits --query properties.configuration.ingress.fqdn --output tsv
```

## Stop updates during a party

A new version ends running games. Before the party:

```bash
gh variable set DEPLOY_TO_AZURE --body false
```

Set it to `true` afterwards. Merges in between are deployed with the next run.

## Check it

- `https://<address>/health` answers `ok`.
- Two phones on 4G can join a room and finish a game.
- A quiet room is still there after 10 minutes. Azure has a 240-second limit for requests and does not
  say whether it applies to open connections. If a connection drops, the phone connects again by
  itself.

## Take it offline

First stop updates as above. Then delete the game and everything else in the group:

```bash
az group delete --subscription "<name of the subscription>" --name multi-hits
```

The image stays on GitHub. To use Azure again, run `infra/setup.sh` again.

## Try the container on a computer

With Docker:

```bash
docker build -t multi-hits .
```

```bash
infra/smoke-test.sh multi-hits
```

```bash
docker run --rm -p 8787:8787 multi-hits
```

Apple's `container` can build and run it with the same options, but not the smoke test. In a folder
with `node_modules`, its builder can stop with "Stream unexpectedly closed"; use a fresh clone there.
