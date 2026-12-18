/// Settings of the kiosk app. Nothing here is secret: the app only opens the
/// public photo booth address. No API key or pairing code is ever stored in it.
const String kStartUrl = 'https://vibrant-gujarat-photo-booth.vercel.app/';

/// The staff pairing page (the code is typed there, never stored in the app).
final String kPairUrl = '${kStartUrl}pair.html';

/// The only host the kiosk may show. Links to anywhere else are ignored.
final String kAllowedHost = Uri.parse(kStartUrl).host;

/// How long the offline screen waits before it tries the booth again.
const Duration kRetryEvery = Duration(seconds: 10);

/// Whether the kiosk may open [url]. Anything but the booth's own https pages
/// is refused, so a visitor cannot wander off to another site.
bool isAllowedNavigation(String url) {
  final uri = Uri.tryParse(url);
  if (uri == null) return false;
  if (uri.scheme == 'about' && url == 'about:blank') return true;
  return uri.scheme == 'https' && uri.host == kAllowedHost;
}
