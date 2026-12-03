# AzureDevopsVisualiser

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 20.3.34.

## Loading data

No data is bundled with the app. On launch you can either:

- **Connect to Azure DevOps**: enter your organisation (e.g. `my-org` or `https://dev.azure.com/my-org`), project and a [personal access token](https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate) with only the **Work Items (Read)** scope (the **How do I get a personal access token?** link under the form walks you through creating one and links straight to your tokens page), click **Load sprints**, tick the sprints you want and click **Visualise selected sprints**. The browser calls the Azure DevOps REST API directly; there's no server component. The PAT is held in this tab's session storage and is sent only to Azure DevOps. Tick **Remember the token in this browser** (off by default) to keep it in local storage for later visits, until you click **Forget PAT** or untick the box. Lanes show the default team's board columns (switch to **States** in the header to see raw states instead).
- **Drop a CSV export**: drag and drop an Azure DevOps work item revision history CSV export onto the page (or click the drop zone to browse for one). It's parsed entirely client-side and never leaves the browser. To make the cards link to their work items, paste any link from the Azure DevOps project into the optional project link field under the drop zone.

See `SPEC.md` for the expected export format and how the live connection chooses work items and revisions.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
