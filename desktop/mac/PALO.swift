// A app do PALO para o Mac: a build web (`npm run build:web`) numa janela
// nativa, com o WebKit do sistema — o mesmo motor do Safari, por isso fica
// igual à web.
//
// A web é servida por um servidor HTTP mínimo, só no 127.0.0.1 e numa porta
// fixa. Assim a página tem uma origem estável (a sessão e as preferências
// ficam guardadas entre arranques) e é um "contexto seguro" (o
// `crypto.randomUUID` com que se criam as tarefas só existe aí).
//
// Compila-se com `desktop/mac/build.sh`, sem projeto do Xcode.

import AppKit
import Network
import WebKit

// MARK: - Servidor local

/// Entrega os ficheiros da build web. Uma rota que não seja um ficheiro dá o
/// `index.html`, como o `rewrites` da Vercel: o Expo Router trata do resto.
final class LocalServer {
    let port: UInt16
    private let root: URL
    private let listener: NWListener
    private let queue = DispatchQueue(label: "palo.server")

    init(root: URL, port: UInt16) throws {
        self.root = root.standardizedFileURL
        self.port = port
        let params = NWParameters.tcp
        // Só o próprio Mac chega aqui: nada fica exposto à rede.
        params.requiredInterfaceType = .loopback
        params.allowLocalEndpointReuse = true
        listener = try NWListener(using: params, on: NWEndpoint.Port(rawValue: port)!)
    }

    /// Começa a ouvir e chama `ready` quando der (ou falhar).
    func start(_ ready: @escaping (Bool) -> Void) {
        var answered = false
        listener.stateUpdateHandler = { state in
            switch state {
            case .ready:
                if !answered { answered = true; DispatchQueue.main.async { ready(true) } }
            case .failed, .cancelled:
                if !answered { answered = true; DispatchQueue.main.async { ready(false) } }
            default:
                break
            }
        }
        listener.newConnectionHandler = { [weak self] connection in
            self?.handle(connection)
        }
        listener.start(queue: queue)
    }

    private func handle(_ connection: NWConnection) {
        connection.start(queue: queue)
        receive(on: connection, buffer: Data())
    }

    private func receive(on connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, done, error in
            guard let self else { return }
            var buffer = buffer
            if let data { buffer.append(data) }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                self.respond(to: buffer.subdata(in: 0..<end.lowerBound), on: connection)
            } else if done || error != nil || buffer.count > 64 * 1024 {
                connection.cancel()
            } else {
                self.receive(on: connection, buffer: buffer)
            }
        }
    }

    private func respond(to head: Data, on connection: NWConnection) {
        let line = String(decoding: head, as: UTF8.self).split(separator: "\r\n").first ?? ""
        let parts = line.split(separator: " ")
        guard parts.count >= 2, parts[0] == "GET" || parts[0] == "HEAD" else {
            send(status: "405 Method Not Allowed", type: "text/plain", body: Data(), on: connection)
            return
        }
        let target = String(parts[1])
        let rawPath = target.split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
        let path = rawPath.removingPercentEncoding ?? rawPath

        var file = root.appendingPathComponent(String(path.drop(while: { $0 == "/" }))).standardizedFileURL
        // Nada fora da pasta da build.
        guard file.path == root.path || file.path.hasPrefix(root.path + "/") else {
            send(status: "403 Forbidden", type: "text/plain", body: Data(), on: connection)
            return
        }
        var isDirectory: ObjCBool = false
        let exists = FileManager.default.fileExists(atPath: file.path, isDirectory: &isDirectory)
        if !exists || isDirectory.boolValue {
            // Um ficheiro que falta (com extensão) é mesmo um 404; uma rota é a app.
            if !exists, !file.pathExtension.isEmpty {
                send(status: "404 Not Found", type: "text/plain", body: Data(), on: connection)
                return
            }
            file = root.appendingPathComponent("index.html")
        }
        guard let body = try? Data(contentsOf: file) else {
            send(status: "404 Not Found", type: "text/plain", body: Data(), on: connection)
            return
        }
        send(status: "200 OK", type: Self.mimeType(for: file.pathExtension), body: parts[0] == "HEAD" ? Data() : body,
             length: body.count, cache: file.lastPathComponent != "index.html", on: connection)
    }

    private func send(status: String, type: String, body: Data, length: Int? = nil, cache: Bool = false, on connection: NWConnection) {
        var head = "HTTP/1.1 \(status)\r\n"
        head += "Content-Type: \(type)\r\n"
        head += "Content-Length: \(length ?? body.count)\r\n"
        // Os ficheiros do Expo têm o hash no nome; o index.html não.
        head += cache ? "Cache-Control: max-age=31536000, immutable\r\n" : "Cache-Control: no-cache\r\n"
        head += "Connection: close\r\n\r\n"
        var payload = Data(head.utf8)
        payload.append(body)
        connection.send(content: payload, completion: .contentProcessed { _ in connection.cancel() })
    }

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Janela

/// O que a página pede à janela: arrastá-la e ampliá-la pelo topo.
private let pageScript = """
window.paloMac = true;
(() => {
  // A faixa de cima da janela arrasta-a, como uma barra de título, menos
  // onde houver um botão, um link ou um campo.
  const band = 46;
  const controls = 'a,button,input,textarea,select,[role=button],[role=link],[role=checkbox],[role=radio],' +
    '[role=menuitem],[role=tab],[role=switch],[role=slider],[contenteditable],[tabindex]';
  const inBand = (e) => e.button === 0 && e.clientY <= band && !(e.target instanceof Element && e.target.closest(controls));
  addEventListener('mousedown', (e) => { if (e.detail === 1 && inBand(e)) webkit.messageHandlers.palo.postMessage('drag'); }, true);
  addEventListener('dblclick', (e) => { if (inBand(e)) webkit.messageHandlers.palo.postMessage('zoom'); }, true);
})();
"""

/// Guarda o último clique, para a janela se arrastar a partir dele quando a
/// página disser que foi na faixa de cima.
final class ShellWebView: WKWebView {
    private(set) var lastMouseDown: NSEvent?

    override func mouseDown(with event: NSEvent) {
        lastMouseDown = event
        super.mouseDown(with: event)
    }
}

/// O `WKUserContentController` segura quem recebe as mensagens; isto evita
/// que segure a janela.
private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}

final class MainWindowController: NSWindowController, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    /// O topo da sidebar na web tem 46 de altura; os botões ficam ao meio dele.
    private let titlebarHeight: CGFloat = 46
    private let trafficLightsLeft: CGFloat = 16

    let webView: ShellWebView
    private let origin: URL

    init(origin: URL) {
        self.origin = origin

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.addUserScript(
            WKUserScript(source: pageScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        webView = ShellWebView(frame: .zero, configuration: config)
        webView.setValue(false, forKey: "drawsBackground")
        if #available(macOS 13.3, *) { webView.isInspectable = true }

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = "PALO"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        // Abaixo disto a web passa para o telemóvel, sem sidebar.
        window.minSize = NSSize(width: 900, height: 560)
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        // O fundo da página (`bg` dos tokens) enquanto a web não pinta.
        window.backgroundColor = NSColor(name: nil) { appearance in
            appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
                ? NSColor(srgbRed: 0x18 / 255, green: 0x19 / 255, blue: 0x1B / 255, alpha: 1)
                : .white
        }
        window.contentView = webView
        window.center()
        window.setFrameAutosaveName("PALO")

        super.init(window: window)
        window.delegate = self
        webView.navigationDelegate = self
        webView.uiDelegate = self
        config.userContentController.add(WeakMessageHandler(self), name: "palo")
        placeTrafficLights()
        webView.load(URLRequest(url: origin))
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) não é usado") }

    // MARK: Botões da janela

    /// Põe os três botões a meio do topo da sidebar, em vez de no canto da
    /// barra de título. O AppKit volta a pô-los no sítio dele quando a janela
    /// muda, por isso isto corre de novo nessas alturas.
    func placeTrafficLights() {
        guard let window, !window.styleMask.contains(.fullScreen),
              let close = window.standardWindowButton(.closeButton),
              let minimize = window.standardWindowButton(.miniaturizeButton),
              let zoom = window.standardWindowButton(.zoomButton),
              let container = close.superview?.superview else { return }
        var frame = container.frame
        frame.size.height = titlebarHeight
        frame.origin.y = window.frame.height - titlebarHeight
        container.frame = frame
        let spacing = minimize.frame.minX - close.frame.minX
        for (index, button) in [close, minimize, zoom].enumerated() {
            button.setFrameOrigin(NSPoint(
                x: trafficLightsLeft + CGFloat(index) * spacing,
                y: ((titlebarHeight - button.frame.height) / 2).rounded()))
        }
    }

    func windowDidResize(_ notification: Notification) { placeTrafficLights() }
    func windowDidEndLiveResize(_ notification: Notification) { placeTrafficLights() }
    func windowDidExitFullScreen(_ notification: Notification) { placeTrafficLights() }
    func windowDidBecomeKey(_ notification: Notification) { placeTrafficLights() }
    func windowDidResignKey(_ notification: Notification) { placeTrafficLights() }
    func windowDidChangeBackingProperties(_ notification: Notification) { placeTrafficLights() }

    // MARK: Mensagens da página

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let window, let action = message.body as? String else { return }
        switch action {
        case "drag":
            if let event = webView.lastMouseDown { window.performDrag(with: event) }
        case "zoom":
            // O que o utilizador escolheu em Definições › Secretária e Dock.
            switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
            case "Minimize": window.performMiniaturize(nil)
            case "None": break
            default: window.performZoom(nil)
            }
        default:
            break
        }
    }

    // MARK: Voltar do browser

    /// Entrar com o Google e os links do email passam pelo browser, e voltam
    /// por `palo://sign-in?code=…` ou `palo://reset-password?code=…`. Só estes
    /// dois ecrãs se abrem de fora; o código só serve a quem fez o pedido (PKCE).
    func open(link: URL) {
        guard let parts = URLComponents(url: link, resolvingAgainstBaseURL: false),
              let screen = parts.host, ["sign-in", "reset-password"].contains(screen),
              var page = URLComponents(url: origin, resolvingAgainstBaseURL: false) else { return }
        page.path = "/" + screen
        page.percentEncodedQuery = parts.percentEncodedQuery
        if let url = page.url { webView.load(URLRequest(url: url)) }
    }

    // MARK: Links

    /// Só a app abre aqui dentro; um link para fora vai para o browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        let inside = (url.host == origin.host && url.port == origin.port) || ["about", "blob", "data"].contains(url.scheme ?? "")
        if inside || action.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
        } else {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        }
    }

    /// Um `target="_blank"` ou `window.open`: para o browser.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    /// Se o processo da página morrer (pouca memória), volta a carregá-la.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: Ampliação

    @objc func zoomIn(_ sender: Any?) { webView.pageZoom = min(webView.pageZoom + 0.1, 2) }
    @objc func zoomOut(_ sender: Any?) { webView.pageZoom = max(webView.pageZoom - 0.1, 0.6) }
    @objc func actualSize(_ sender: Any?) { webView.pageZoom = 1 }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate {
    /// Uma porta fixa: a origem (e com ela a sessão guardada) não muda entre arranques.
    private static let port: UInt16 = 47831

    private var server: LocalServer?
    private var controller: MainWindowController?
    /// Um `palo://` que chegou antes de haver janela.
    private var pendingLink: URL?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = makeMenu()
        // Para desenvolver: `PALO_DEV_URL=http://localhost:8081 <app>/Contents/MacOS/PALO`
        // abre o servidor do Expo em vez da build, com as alterações ao vivo.
        if let dev = ProcessInfo.processInfo.environment["PALO_DEV_URL"].flatMap(URL.init(string:)) {
            open(dev)
            return
        }
        guard let web = Bundle.main.resourceURL?.appendingPathComponent("web"),
              FileManager.default.fileExists(atPath: web.appendingPathComponent("index.html").path) else {
            fail("A app foi compilada sem a versão web. Corre `npm run build:mac` outra vez.")
            return
        }
        do {
            let server = try LocalServer(root: web, port: Self.port)
            self.server = server
            server.start { [weak self] ok in
                guard let self else { return }
                guard ok else {
                    self.fail("A porta \(Self.port) está ocupada. Fecha a outra cópia do PALO e abre de novo.")
                    return
                }
                self.open(URL(string: "http://127.0.0.1:\(Self.port)/")!)
            }
        } catch {
            fail("Não foi possível arrancar: \(error.localizedDescription)")
        }
    }

    private func open(_ url: URL) {
        let controller = MainWindowController(origin: url)
        self.controller = controller
        if let link = pendingLink {
            pendingLink = nil
            controller.open(link: link)
        }
        controller.showWindow(nil)
        if #available(macOS 14, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
    }

    /// O browser devolve aqui quem acabou de entrar ou abriu um link do email.
    func application(_ application: NSApplication, open urls: [URL]) {
        guard let link = urls.last(where: { $0.scheme == "palo" }) else { return }
        guard let controller else {
            pendingLink = link
            return
        }
        controller.open(link: link)
        controller.showWindow(nil)
    }

    /// Fechar a janela não fecha a app; carregar no ícone da Dock trá-la de volta.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { controller?.showWindow(nil) }
        return true
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    private func fail(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "O PALO não abriu"
        alert.informativeText = message
        alert.alertStyle = .critical
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: Menu

    @objc private func zoomIn(_ sender: Any?) { controller?.zoomIn(sender) }
    @objc private func zoomOut(_ sender: Any?) { controller?.zoomOut(sender) }
    @objc private func actualSize(_ sender: Any?) { controller?.actualSize(sender) }

    private func makeMenu() -> NSMenu {
        let main = NSMenu()

        let app = NSMenu(title: "PALO")
        app.addItem(withTitle: "Acerca do PALO", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        let services = NSMenu(title: "Serviços")
        app.addItem(withTitle: "Serviços", action: nil, keyEquivalent: "").submenu = services
        NSApp.servicesMenu = services
        app.addItem(.separator())
        app.addItem(withTitle: "Ocultar PALO", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = app.addItem(withTitle: "Ocultar outras", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.command, .option]
        app.addItem(withTitle: "Mostrar todas", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Sair do PALO", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        main.addItem(withTitle: "PALO", action: nil, keyEquivalent: "").submenu = app

        // Sem este menu, ⌘C, ⌘V e companhia não chegam aos campos da página.
        let edit = NSMenu(title: "Edição")
        edit.addItem(withTitle: "Desfazer", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "Refazer", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "Cortar", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copiar", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Colar", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Selecionar tudo", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        main.addItem(withTitle: "Edição", action: nil, keyEquivalent: "").submenu = edit

        let view = NSMenu(title: "Visualização")
        view.addItem(withTitle: "Tamanho real", action: #selector(actualSize(_:)), keyEquivalent: "0").target = self
        view.addItem(withTitle: "Aumentar", action: #selector(zoomIn(_:)), keyEquivalent: "+").target = self
        view.addItem(withTitle: "Diminuir", action: #selector(zoomOut(_:)), keyEquivalent: "-").target = self
        view.addItem(.separator())
        let fullScreen = view.addItem(withTitle: "Entrar em ecrã completo", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreen.keyEquivalentModifierMask = [.command, .control]
        main.addItem(withTitle: "Visualização", action: nil, keyEquivalent: "").submenu = view

        let window = NSMenu(title: "Janela")
        window.addItem(withTitle: "Minimizar", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        window.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        window.addItem(withTitle: "Fechar", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        main.addItem(withTitle: "Janela", action: nil, keyEquivalent: "").submenu = window
        NSApp.windowsMenu = window

        return main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
