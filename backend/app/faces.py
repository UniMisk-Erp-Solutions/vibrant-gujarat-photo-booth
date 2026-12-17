"""Checks that a visitor's photograph shows at least one human face.

A paid portrait of an empty camera view would invent a stranger, so the photo is
checked before anything is sent to the AI provider. The check runs on this
computer with OpenCV's bundled face detectors; the photo is not sent anywhere
and not stored.

It is deliberately lenient, because turning away a real visitor is worse than
letting a poor photo through: it accepts small faces, which suits groups, and uses two
detectors so that one missing a face does not turn a visitor away. It is not a guarantee: a very
dark, blurred or heavily covered face may be missed, and a poster or a picture
of a face on a screen may pass.
"""

import io
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

# (file, neighbours): more neighbours means fewer false alarms. Tuned on empty rooms,
# scenery and group photographs; the side-face detector was dropped as it fires on
# almost anything and found no extra real faces.
_CASCADES = (("haarcascade_frontalface_default.xml", 6), ("haarcascade_frontalface_alt2.xml", 4))
_WORKING_LONG_EDGE = 960  # detection is faster, and small faces still show, at this size


@lru_cache(maxsize=1)
def _detectors() -> tuple[tuple[cv2.CascadeClassifier, int], ...]:
    found = []
    for name, neighbours in _CASCADES:
        detector = cv2.CascadeClassifier(cv2.data.haarcascades + name)
        if detector.empty():
            raise RuntimeError(f"face detector missing: {name}")
        found.append((detector, neighbours))
    return tuple(found)


def _gray(photo: bytes) -> np.ndarray:
    image = Image.open(io.BytesIO(photo)).convert("L")
    image.thumbnail((_WORKING_LONG_EDGE, _WORKING_LONG_EDGE))
    return cv2.equalizeHist(np.asarray(image))


def has_face(photo: bytes) -> bool:
    gray = _gray(photo)
    smallest = max(24, min(gray.shape) // 20)
    return any(
        len(detector.detectMultiScale(gray, 1.1, neighbours, minSize=(smallest, smallest)))
        for detector, neighbours in _detectors()
    )
