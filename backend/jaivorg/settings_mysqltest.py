from jaivorg.settings_test import *
from jaivorg.settings import DATABASES as _DB
DATABASES = {"default": {**_DB["default"], "TEST": {"NAME": "test_jaivorg"}}}
