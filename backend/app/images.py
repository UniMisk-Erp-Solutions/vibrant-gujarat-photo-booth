"""Checks and cleans photographs in memory. Nothing here writes to disk."""

from io import BytesIO

from PIL import Image, ImageDraw, ImageOps

from . import output

MIN_SIDE = 256
MAX_PIXELS = 40_000_000
SEND_LONG_EDGE = 2048
ACCEPTED_FORMATS = ("PNG", "JPEG")


class InvalidImage(ValueError):
    """The message is safe to show and to log: it never includes image data."""


def _open(data: bytes) -> Image.Image:
    try:
        image = Image.open(BytesIO(data), formats=ACCEPTED_FORMATS)
        # The size comes from the header, before any pixels are decoded
        if image.width * image.height > MAX_PIXELS:
            raise InvalidImage("image is too large")
        image.load()
    except InvalidImage:
        raise
    except Exception:
        raise InvalidImage("not a readable PNG or JPEG image") from None
    return image


def _jpeg(image: Image.Image) -> bytes:
    buffer = BytesIO()
    image.save(buffer, "JPEG", quality=92)
    return buffer.getvalue()


def prepare_photo(data: bytes) -> bytes:
    """Upright, at most 2048 px, JPEG, with no metadata."""
    image = _open(data)
    if min(image.size) < MIN_SIDE:
        raise InvalidImage("image is too small")
    image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((SEND_LONG_EDGE, SEND_LONG_EDGE), Image.Resampling.LANCZOS)
    image.info.clear()
    return _jpeg(image)


class WrongOutput(ValueError):
    """A generated file that is not a 1k 2:3 PNG."""


def check_result(data: bytes) -> tuple[bytes, str]:
    """Confirms a generated file is a 1k 2:3 PNG. It is never resized here."""
    try:
        image = _open(data)
    except InvalidImage:
        raise WrongOutput("unreadable") from None
    if image.format != "PNG":
        raise WrongOutput("not_png")
    if max(image.size) > output.MAX_LONG_EDGE or image.width * image.height > output.MAX_PIXELS:
        raise WrongOutput("too_large")
    if abs(image.width / image.height - 2 / 3) > 0.01:
        raise WrongOutput("wrong_ratio")
    return data, output.MEDIA_TYPE


def mock_result(photo: bytes) -> bytes:
    """A tinted, framed 2:3 PNG cut from the photo, standing in for the AI.

    Cropped from the centre, at most 836 x 1254, and never enlarged.
    """
    image = _open(photo).convert("RGB")
    unit = int(min(image.width / 2, image.height / 3, output.WIDTH / 2))
    crop_width = min(image.width, image.height * 2 / 3)
    crop_height = crop_width * 3 / 2
    left = (image.width - crop_width) / 2
    top = (image.height - crop_height) / 2
    image = image.resize(
        (unit * 2, unit * 3),
        Image.Resampling.LANCZOS,
        box=(left, top, left + crop_width, top + crop_height),
    )
    image = Image.blend(image, Image.new("RGB", image.size, "#b96545"), 0.18)
    edge = max(4, round(min(image.size) * 0.035))
    ImageDraw.Draw(image).rectangle(
        (0, 0, image.width - 1, image.height - 1), outline="#244a3b", width=edge
    )
    buffer = BytesIO()
    image.save(buffer, "PNG")
    return buffer.getvalue()
