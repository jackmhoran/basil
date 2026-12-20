import AuthenticationServices
import Capacitor
import UIKit

/// Sign in with Apple, plus which APNs environment this build's push tokens belong to.
/// The JavaScript side is src/lib/native.ts.
@objc(BasilNativePlugin)
class BasilNativePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "BasilNativePlugin"
    let jsName = "BasilNative"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pushEnvironment", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInWithApple", returnType: CAPPluginReturnPromise)
    ]

    private var appleCall: CAPPluginCall?

    /// Builds run from Xcode get sandbox tokens; TestFlight and the App Store get production ones.
    @objc func pushEnvironment(_ call: CAPPluginCall) {
        #if DEBUG
        call.resolve(["environment": "sandbox"])
        #else
        call.resolve(["environment": "production"])
        #endif
    }

    @objc func signInWithApple(_ call: CAPPluginCall) {
        guard let nonce = call.getString("hashedNonce") else {
            call.reject("Missing nonce")
            return
        }
        DispatchQueue.main.async {
            guard self.appleCall == nil else {
                call.reject("Sign in is already open")
                return
            }
            self.appleCall = call
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }
}

extension BasilNativePlugin: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        defer { appleCall = nil }
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken,
              let token = String(data: data, encoding: .utf8) else {
            appleCall?.reject("Apple didn't return a sign-in token")
            return
        }
        // Apple only sends the name the very first time someone signs in.
        let name = credential.fullName.map { PersonNameComponentsFormatter().string(from: $0) } ?? ""
        appleCall?.resolve(["identityToken": token, "name": name])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        defer { appleCall = nil }
        let cancelled = (error as? ASAuthorizationError)?.code == .canceled
        appleCall?.reject(error.localizedDescription, cancelled ? "CANCELLED" : "FAILED")
    }
}
