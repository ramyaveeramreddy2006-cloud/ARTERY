"""Artery AI research and clinical-workflow API.

Provides image quality checks, vessel segmentation, QCA candidate localization,
optional CADICA research lesion boxes, and clinician review workflows. Research
candidate outputs are not confirmed stenosis diagnoses.
"""

from __future__ import annotations
import os
import re
import json
import csv
import logging
import hmac
import hashlib
import secrets
import sqlite3
import mimetypes
import subprocess
import sys
import tempfile
import base64
import io
import smtplib
import ssl
import time
import threading
import zipfile
from collections import defaultdict
from email.message import EmailMessage
from email.parser import BytesParser
from email.policy import default as email_policy_default
from functools import lru_cache
import numpy as np
import cv2
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, Any, Literal
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Form, Header, BackgroundTasks, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field
