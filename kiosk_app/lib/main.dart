import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'kiosk_config.dart';

const Color _forest = Color(0xFF244A3B);
const Color _cream = Color(0xFFFAF7F0);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // A portrait kiosk that never sleeps and shows no system bars
  await SystemChrome.setPreferredOrientations(const [
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  await WakelockPlus.enable();
  runApp(const KioskApp());
}

class KioskApp extends StatelessWidget {
  const KioskApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Vibrant Gujarat Photo Booth',
      home: KioskPage(),
    );
  }
}

class KioskPage extends StatefulWidget {
  const KioskPage({super.key});

  @override
  State<KioskPage> createState() => _KioskPageState();
}

class _KioskPageState extends State<KioskPage> {
  late final WebViewController _controller;
  late final AppLifecycleListener _lifecycle;
  Timer? _retry;
  bool _loading = true;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    // The booth asks for the camera: the tablet allows it here, and nothing else
    _controller = WebViewController(onPermissionRequest: _onPermissionRequest)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(_forest)
      ..enableZoom(false)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) => isAllowedNavigation(request.url)
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onPageStarted: (_) => setState(() => _loading = true),
          onPageFinished: (_) => setState(() => _loading = false),
          onWebResourceError: (error) {
            // Only a failure of the page itself matters, not of one picture
            if (error.isForMainFrame ?? false) _showOffline();
          },
        ),
      )
      ..loadRequest(Uri.parse(kStartUrl));

    final platform = _controller.platform;
    if (platform is AndroidWebViewController) {
      platform
        ..setMediaPlaybackRequiresUserGesture(false)
        // The booth lays itself out for its own text size: ignore the tablet's font scale
        ..setTextZoom(100)
        // No stretch effect at the page edges: one less thing to draw on a slow screen
        ..setOverScrollMode(WebViewOverScrollMode.never);
    }

    // The system bars come back after a dialog or an app switch: hide them again
    _lifecycle = AppLifecycleListener(onResume: () {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
      WakelockPlus.enable();
    });
    // Ask once at start, so the first visitor is not met by a permission box
    Permission.camera.request();
  }

  Future<void> _onPermissionRequest(WebViewPermissionRequest request) async {
    final wantsCamera = request.types.contains(WebViewPermissionResourceType.camera);
    final otherThings = request.types.any((t) => t != WebViewPermissionResourceType.camera);
    // Only the camera is ever allowed. Microphone and the rest are refused.
    if (!wantsCamera || otherThings) return request.deny();
    final status = await Permission.camera.request();
    if (status.isGranted) {
      await request.grant();
    } else {
      await request.deny();
    }
  }

  void _showOffline() {
    if (!mounted) return;
    setState(() {
      _failed = true;
      _loading = false;
    });
    _retry?.cancel();
    _retry = Timer.periodic(kRetryEvery, (_) => _tryAgain());
  }

  void _openPairing() {
    _controller.loadRequest(Uri.parse(kPairUrl));
  }

  void _tryAgain() {
    _retry?.cancel();
    if (!mounted) return;
    setState(() {
      _failed = false;
      _loading = true;
    });
    _controller.loadRequest(Uri.parse(kStartUrl));
  }

  @override
  void dispose() {
    _retry?.cancel();
    _lifecycle.dispose();
    WakelockPlus.disable();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // The back button does nothing: a visitor cannot leave the booth
    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: _forest,
        body: SafeArea(
          top: false,
          bottom: false,
          child: Stack(
            children: [
              Positioned.fill(child: WebViewWidget(controller: _controller)),
              if (_loading && !_failed) const _Loading(),
              // Staff only: long-press the top-left corner to open the pairing page
              Positioned(
                left: 0,
                top: 0,
                width: 90,
                height: 90,
                child: GestureDetector(
                  behavior: HitTestBehavior.translucent,
                  onLongPress: _openPairing,
                ),
              ),
              if (_failed) _Offline(onRetry: _tryAgain),
            ],
          ),
        ),
      ),
    );
  }
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    return const Positioned(
      left: 0,
      right: 0,
      top: 0,
      // A still bar: an animated one repaints the screen on every frame while the page loads
      child: LinearProgressIndicator(minHeight: 4, value: 0.35, color: _cream, backgroundColor: _forest),
    );
  }
}

class _Offline extends StatelessWidget {
  const _Offline({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Positioned.fill(
      child: ColoredBox(
        color: _forest,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(40),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.wifi_off_rounded, size: 72, color: _cream),
                const SizedBox(height: 24),
                const Text(
                  'The photo booth cannot connect right now.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: _cream, fontSize: 28, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Please ask our staff. It will try again by itself.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: _cream, fontSize: 20),
                ),
                const SizedBox(height: 32),
                FilledButton(
                  onPressed: onRetry,
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFFB96545),
                    foregroundColor: _cream,
                    padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 18),
                  ),
                  child: const Text('Try again', style: TextStyle(fontSize: 22)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
