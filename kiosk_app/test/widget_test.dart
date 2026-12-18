import 'package:flutter_test/flutter_test.dart';
import 'package:vibrant_gujarat_kiosk/kiosk_config.dart';

void main() {
  test('the kiosk opens the booth address over https', () {
    expect(Uri.parse(kStartUrl).scheme, 'https');
    expect(isAllowedNavigation(kStartUrl), isTrue);
    expect(isAllowedNavigation('${kStartUrl}api/health'), isTrue);
  });

  test('the kiosk refuses every other address', () {
    expect(isAllowedNavigation('https://example.com/'), isFalse);
    expect(isAllowedNavigation('http://$kAllowedHost/'), isFalse);
    expect(isAllowedNavigation('https://$kAllowedHost.evil.test/'), isFalse);
    expect(isAllowedNavigation('intent://camera#Intent;end'), isFalse);
    expect(isAllowedNavigation('javascript:alert(1)'), isFalse);
    expect(isAllowedNavigation('not a url'), isFalse);
  });
}
