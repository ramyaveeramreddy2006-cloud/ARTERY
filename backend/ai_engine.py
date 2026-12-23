"""Artery AI research inference engine.

Runs vessel segmentation, QCA radius-profile candidate localization, optional
CADICA lesion-box inference, and clinician-review visualizations. Candidates
are not confirmed stenosis diagnoses or calibrated measurements.
"""

import os
import sys
import base64
import io
import logging
import time
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import scipy.ndimage as ndi
import joblib

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
TRAINING_DIR = os.path.join(PROJECT_ROOT, "training")
MODELS_DIR = os.path.join(TRAINING_DIR, "models")
DATASET_DIR = os.path.join(PROJECT_ROOT, "dataset")

sys.path.insert(0, TRAINING_DIR)
from feature_extractor import segment_coronary_vessels
try:
    from cadica_detector import CadicaBoxDetector, decode_boxes
except ImportError as exc:
    # PyTorch and the CADICA detector are optional at runtime. Keep the core
    # API available when the optional research dependency is not installed.
    CadicaBoxDetector = None
    decode_boxes = None
    logging.getLogger(__name__).info(
        "Optional CADICA lesion detector unavailable; continuing without it: %s", exc
    )
# Package-aware import; backend directory is already on sys.path for direct runs.
if __package__:
    from .image_quality import inspect_grayscale_image, median_denoising_previews
else:
    from image_quality import inspect_grayscale_image, median_denoising_previews

logger = logging.getLogger(__name__)

class ArteryAIEngine:
    def __init__(self):
        self.detector = None
        self.severity_classifier = None
