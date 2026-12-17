
import WebKit

#if os(iOS)
import UIKit
typealias PlatformViewController = UIViewController
#elseif os(macOS)
import Cocoa
import SafariServices
typealias PlatformViewController = NSViewController
#endif

let extensionBundleIdentifier = "com.lunatech.safaricookiecleaner.extension"

class ViewController: PlatformViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self

#if os(iOS)
        self.webView.scrollView.isScrollEnabled = false
#endif

        self.webView.configuration.userContentController.add(self, name: "controller")

        self.webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
#if os(iOS)
        webView.evaluateJavaScript("show('ios')")
#elseif os(macOS)
        webView.evaluateJavaScript("show('mac')")

        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { (state, error) in
            guard let state = state, error == nil else {
                self.showExtensionError(
                    error ?? NSError(
                        domain: "SafariCookieCleaner",
                        code: 1,
                        userInfo: [
                            NSLocalizedDescriptionKey:
                                "Safari could not read the extension status.",
                        ]
                    )
                )
                return
            }

            DispatchQueue.main.async {
                if #available(macOS 13, *) {
                    webView.evaluateJavaScript("show('mac', \(state.isEnabled), true)")
                } else {
                    webView.evaluateJavaScript("show('mac', \(state.isEnabled), false)")
                }
            }
        }
#endif
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
#if os(macOS)
        guard message.body as? String == "open-preferences" else {
            return
        }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { error in
            guard let error = error else {
                DispatchQueue.main.async {
                    NSApplication.shared.terminate(nil)
                }
                return
            }
            self.showExtensionError(error)
        }
#endif
    }

#if os(macOS)
    private func showExtensionError(_ error: Error) {
        guard
            let data = try? JSONSerialization.data(
                withJSONObject: [error.localizedDescription]
            ),
            let messages = String(data: data, encoding: .utf8)
        else {
            return
        }

        DispatchQueue.main.async {
            self.webView.evaluateJavaScript("showError(\(messages)[0])")
        }
    }
#endif
}
