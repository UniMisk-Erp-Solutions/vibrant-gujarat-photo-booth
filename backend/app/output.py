"""The fixed output of every portrait. These are deliberately not settings: no
environment variable and no request from the kiosk can raise them.
"""

RESOLUTION = "1k"
ASPECT_RATIO = "2:3"
FORMAT = "png"
MEDIA_TYPE = "image/png"
COUNT = 1

# The size the model returned at 1k and 2:3, and the largest mock result
WIDTH, HEIGHT = 836, 1254
# A returned image above these is not 1k. 1.5k has about twice the pixels.
MAX_LONG_EDGE = 1280
MAX_PIXELS = 1_100_000
