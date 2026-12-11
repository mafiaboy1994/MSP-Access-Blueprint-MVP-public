# Hosting MSP Access Blueprint

The production build contains HTML, JavaScript, CSS and fictional samples. The browser runs the designer, validates the blueprint and generates downloads. A static host serves the files from `dist/`. Use a dedicated site for the app.

## Project hosting

| Site | Availability | Publication |
| --- | --- | --- |
| Public demo | GitHub Pages | **Publish public demo** runs on pushes to `main` and can also be run manually. |
| Invite-only preview | Azure App Service on Free F1, currently stopped | A push to `main` can deploy when `AZURE_PREVIEW_ENABLED` is `true`. Microsoft Entra sign-in controls access to the running site. |

## Build the site locally

From the repository root with Node.js 22.12 or a later 22.x release installed:

```powershell
npm ci
npm run build
```

The output directory is `dist/`, with `index.html` and `assets/` at its root. Build using Node.js on the development machine or in CI. The deployed Windows site serves the built files with IIS. [Vite production build](https://vite.dev/guide/static-deploy.html#building-the-app)

## Azure App Service on Windows

1. Create a **Web App** with **Publish** set to **Code**, **Operating System** set to **Windows**, and **Runtime stack** set to **ASP.NET V4.8**. This selects the Windows IIS host for the static files. [Microsoft App Service quickstart](https://learn.microsoft.com/en-us/azure/app-service/quickstart-dotnetcore)
2. For a private preview, enable **HTTPS Only** and configure sign-in before uploading the build. [Restrict access with Microsoft Entra](#restrict-access-with-microsoft-entra)
3. Package the **contents** of `dist/` and deploy the ZIP to the intended web app. Use `az login` and check `az account show` to confirm your Azure CLI subscription. Use the values for your subscription, resource group, and web app in the command. [App Service ZIP deployment](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip)

   ```powershell
   $blueprintZip = Join-Path ([System.IO.Path]::GetTempPath()) "msp-access-blueprint.zip"
   Compress-Archive -Path .\dist\* -DestinationPath $blueprintZip -Force
   az webapp deploy --subscription "YOUR_SUBSCRIPTION_ID" --resource-group "YOUR_RESOURCE_GROUP" --name "YOUR_WEB_APP" --src-path $blueprintZip --type zip
   ```

4. Open the HTTPS **Default domain** from the Web App **Overview**. The `.scm` address in deployment output is the deployment endpoint. If the App Service welcome page appears, put `index.html` first under **Default documents** and check that the ZIP extracted it directly under `wwwroot`. Leave ZIP build automation off for this prebuilt package. [Default documents](https://learn.microsoft.com/en-us/azure/app-service/web-sites-configure#configure-default-documents) · [ZIP build automation](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip#enable-build-automation-for-zip-deploy)
5. Load the Managed Azure example, select a customer in **Access review**, and download or import a fictional blueprint to check the browser workflow. Your hosted site starts with its own browser storage. To move a design from localhost, export it there and import it on the new site.

If you want to serve `samples/fictional-blueprint.yaml` directly and IIS returns `404.3`, add a `.yaml` static MIME mapping to a `web.config` alongside `index.html` in the Windows deployment package. The profile picker and browser file import and export are independent of the hosted sample URL. [IIS static MIME mappings](https://learn.microsoft.com/en-us/iis/configuration/system.webServer/staticContent/mimeMap)

If plan creation fails with a quota error, check the requested SKU and the total regional limit under **Quotas → App Service**. Choose a region with room under both limits or request capacity for the desired SKU. [App Service quota troubleshooting](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/troubleshoot-non-zone-redundant-quota-requests)

## Restrict access with Microsoft Entra

1. In the Web App, open **Settings → Authentication → Add identity provider**. Select **Microsoft**, choose the current workforce tenant, and create a single-tenant app registration.
2. Set the **Tenant requirement** to allow requests from the app registration's tenant. Under **Identity requirement**, select **Allow requests from specific identities** and enter the Entra **Object ID** of each approved user, including yourself.
3. Select **Require authentication** and **HTTP 302 Found redirect** for unauthenticated requests. If the enterprise application requires assignment, also assign the approved users under **Enterprise applications → your app → Users and groups**. [App Service Entra configuration](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad) · [Enterprise app assignments](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-user-or-group-access-portal)
4. For an external tester, invite them as a guest in your tenant and have them accept. Add the Object ID of the guest account from your tenant to the App Service allowlist. [Entra guest invitations](https://learn.microsoft.com/en-us/entra/external-id/add-users-administrator)
5. Test in a private browser window. Signed-out requests to the site and its static files should redirect to sign-in. An approved account should see the profile picker, and an account outside the allowlist should be denied.

## Deploy the private preview from GitHub Actions

The CI workflow can deploy the exact build that passed type checking and tests on `main`. The deploy job checks that the destination Web App requires authentication before publishing the ZIP.

1. Create a dedicated Microsoft Entra deployment identity and grant it **Website Contributor** scoped to the existing Web App. Add a GitHub OIDC federated credential for this repository's `refs/heads/main` branch. Use issuer `https://token.actions.githubusercontent.com`, audience `api://AzureADTokenExchange`, and the subject format GitHub uses for your repository. New GitHub.com repositories use a subject that includes the owner and repository IDs. [App Service OIDC setup](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions#generate-deployment-credentials) · [GitHub OIDC subject formats](https://docs.github.com/en/actions/reference/security/oidc)
2. In the repository, open **Settings → Secrets and variables → Actions**. Add these repository secrets. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)

   | Name | Value |
   | --- | --- |
   | `AZURE_PREVIEW_CLIENT_ID` | Deployment identity's application (client) ID |
   | `AZURE_PREVIEW_TENANT_ID` | Azure subscription's Microsoft Entra tenant ID |
   | `AZURE_PREVIEW_SUBSCRIPTION_ID` | Subscription ID of the Web App |
   | `AZURE_PREVIEW_WEBAPP_ID` | Full Web App resource ID, available from `az webapp show --query id` |

3. When you want to resume automatic preview deployments, start the Web App, verify the Entra access controls above, and set the repository variable `AZURE_PREVIEW_ENABLED` to `true` under **Variables**. After the next push to `main`, check **Deploy to Azure preview** in the **CI** run and verify the site using the HTTPS **Default domain**. [GitHub Actions variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables)

To pause automatic deployments, set `AZURE_PREVIEW_ENABLED` to `false` or remove it. Use App Service controls to stop or start the Web App separately. CI checks and GitHub Pages publication can continue while the preview is stopped.

Before re-enabling preview deployment, verify that an approved account can load the app and a signed-in account outside the allowlist is denied. CI checks the App Service authentication flags. The invite-only restriction depends on the configured Entra identity allowlist. [Microsoft Entra authorization checks](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad)

## Azure App Service on Linux

A Linux Web App using the built-in Node.js stack can serve the same ZIP with PM2. After publishing the package to `/home/site/wwwroot`, set the app's **Startup Command** to the following. App Service supplies `PORT` to the Node.js container. Apply the same sign-in controls as for the Windows path if this is a private preview. [App Service Node.js startup commands](https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs) · [PM2 static file serving](https://pm2.keymetrics.io/docs/usage/expose/)

```sh
pm2 serve /home/site/wwwroot "$PORT" --no-daemon
```

## Other static hosts

Azure Static Web Apps can build and serve the frontend using `npm run build` with `dist` as the output location. [Azure Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/deploy-web-framework)

## GitHub Pages

GitHub Pages can serve `dist/` through a separate GitHub Actions deployment workflow. A personal GitHub Pro account can publish Pages from a private repository, with the site publicly accessible. Restricting a Pages site to repository readers requires a private or internal repository owned by an eligible GitHub Enterprise Cloud organisation. For private hosting from a personal repository, use [Azure App Service with Microsoft Entra sign-in](#azure-app-service-on-windows). [GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages) · [GitHub Pages access control](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites) · [Vite on GitHub Pages](https://vite.dev/guide/static-deploy.html#github-pages)

1. After making the repository public, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. [Choose a Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
2. Push to `main` to publish the public demo automatically, or open **Actions → Publish public demo → Run workflow** and select `main` to publish manually. The workflow tests and builds the app, uploads `dist/`, and publishes it to the `github-pages` environment. [Pages workflow setup](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
3. Find the public URL in **Settings → Pages** after the workflow succeeds. Each site has its own browser storage, so use YAML or JSON export and import to move a blueprint between them.

For changes developed on `dev`, open a pull request into `main`. CI checks the app version on the pull request. GitHub Pages publishes after the merge updates `main`. See [Versioning](../CONTRIBUTING.md#versioning).

Manage the public demo hostname under **Settings → Pages → Custom domain**. GitHub ignores the repository's `CNAME` file when Pages publishes through a custom Actions workflow. [GitHub Pages custom domain troubleshooting](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages#cname-errors)

## GitHub Releases

When **CI** succeeds for a push to `main`, **Publish versioned release** reads that commit's app version from `package.json`. It creates a matching tag such as `v0.1.2` on the verified commit and publishes the GitHub Release with generated notes. Tags and releases are created for successful runs after the workflow is merged into `main`. Pages publication and GitHub release creation run separately.

Rerunning the release workflow can finish a release if its tag already points to the verified commit. The workflow stops if the tag points to a different commit or a draft release already exists. [GitHub release notes](https://cli.github.com/manual/gh_release_create)
