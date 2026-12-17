"""Keeps addresses that open a visitor's photo out of the access log."""

import logging
import re

PRIVATE_PATH = re.compile(r"(/api/generations/|/d/)[^/?\s]+")


class HideSecretPaths(logging.Filter):
    """A job ID or download token in a logged path would be a working link."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(
                PRIVATE_PATH.sub(r"\1:id", arg) if isinstance(arg, str) else arg for arg in record.args
            )
        return True


HIDE_SECRETS = HideSecretPaths()
