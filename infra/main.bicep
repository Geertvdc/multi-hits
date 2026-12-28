// The party server in Azure Container Apps. Deployed by .github/workflows/deploy.yml.
targetScope = 'resourceGroup'

@description('The image to run, with its digest')
param image string
param name string = 'multi-hits'
param location string = resourceGroup().location

resource environment 'Microsoft.App/managedEnvironments@2025-01-01' = {
  name: name
  location: location
  properties: {
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

resource app 'Microsoft.App/containerApps@2025-01-01' = {
  name: name
  location: location
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 8787
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'server'
          image: image
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          probes: [
            {
              type: 'Startup'
              httpGet: {
                path: '/health'
                port: 8787
              }
              periodSeconds: 2
              failureThreshold: 30
            }
            {
              type: 'Liveness'
              httpGet: {
                path: '/health'
                port: 8787
              }
              periodSeconds: 10
              failureThreshold: 6
            }
          ]
        }
      ]
      // Rooms live in memory: a second copy would not know them, and scaling to zero ends every game.
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
    }
  }
}
