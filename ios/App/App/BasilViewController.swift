import Capacitor
import UIKit

/// Capacitor's web view with the few native touches the web app can't do itself.
class BasilViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BasilNativePlugin())
        // Swipe from the left edge to go back, like every other iPhone app.
        webView?.allowsBackForwardNavigationGestures = true
    }
}
