import viteConfig from './vite.config'

// Compile SFC templates for the custom Vue test renderer; no DOM dependency is needed.
export default {
  ...viteConfig,
  test: {
    testTransformMode: { web: ['**/ServiceConnectionPanel.test.ts', '**/MapDeliveryPanel.test.ts', '**/FeedbackPage.test.ts', '**/CredentialRecovery.test.ts', '**/TourismCatalog.test.ts', '**/TourismExplorer.test.ts', '**/TourismFocus.test.ts', '**/AdminAnalytics.test.ts', '**/CatalogFilters.test.ts', '**/AdminSessionView.test.ts', '**/DeliveryAddressField.test.ts', '**/AdminSimulationPersistence.test.ts', '**/AdminMapRouteStops.test.ts', '**/ReportSanctions.test.ts', '**/NotificationBell.test.ts', '**/FeedbackHistory.test.ts'] },
  },
}
