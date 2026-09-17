#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
تشخیص کپچای اعتبار تابان با مدل کوچک آموزش‌دیده روی ۱۰۰۰ تصویر برچسب‌خورده شما.

فقط به numpy و Pillow نیاز دارد (بدون TensorFlow):
    pip install numpy pillow

استفاده:
    from solve_captcha import solve
    code = solve(image_bytes)             # یا solve("captcha.png")
"""

import io
import os

import numpy as np
from PIL import Image, ImageFilter

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "captcha_model.npz")

X0 = [12, 37, 62, 87]   # محل افقی چهار رقم
SEG_W, Y0, Y1 = 26, 12, 52

_model = None


def _load(model_path=MODEL_PATH):
    global _model
    if _model is None:
        _model = dict(np.load(model_path))
    return _model


def _segments(image):
    if isinstance(image, (bytes, bytearray)):
        im = Image.open(io.BytesIO(image))
    elif isinstance(image, str):
        im = Image.open(image)
    else:
        im = image
    im = im.convert("RGB")
    if im.size != (145, 56):
        im = im.resize((145, 56), Image.BILINEAR)
    im = im.filter(ImageFilter.MedianFilter(3))
    a = np.asarray(im).astype(np.float32)
    dark = np.clip((150 - a.mean(2)) / 150, 0, 1)
    return np.stack([dark[Y0:Y1, x:x + SEG_W] for x in X0])[:, None]


def _im2col(x, k):
    n, c, h, w = x.shape
    oh, ow = h - k + 1, w - k + 1
    s = x.strides
    v = np.lib.stride_tricks.as_strided(
        x, (n, c, oh, ow, k, k), (s[0], s[1], s[2], s[3], s[2], s[3])
    )
    return v.reshape(n, c, oh, ow, k * k).transpose(0, 2, 3, 1, 4).reshape(n * oh * ow, c * k * k), oh, ow


def _conv(x, W, b, k=3):
    col, oh, ow = _im2col(np.ascontiguousarray(x), k)
    out = col @ W + b
    return out.reshape(x.shape[0], oh, ow, -1).transpose(0, 3, 1, 2)


def _pool(x):
    n, c, h, w = x.shape
    h2, w2 = h // 2, w // 2
    return x[:, :, : h2 * 2, : w2 * 2].reshape(n, c, h2, 2, w2, 2).max(axis=(3, 5))


def predict_digits(image, model_path=MODEL_PATH):
    m = _load(model_path)
    x = _segments(image)
    x = _pool(np.maximum(_conv(x, m["c1W"], m["c1b"]), 0))
    x = _pool(np.maximum(_conv(x, m["c2W"], m["c2b"]), 0))
    logits = x.reshape(len(x), -1) @ m["fW"] + m["fb"]
    e = np.exp(logits - logits.max(1, keepdims=True))
    prob = e / e.sum(1, keepdims=True)
    return logits.argmax(1), prob.max(1)


def solve(image, model_path=MODEL_PATH):
    digits, _ = predict_digits(image, model_path)
    return "".join(str(int(d)) for d in digits)


def solve_with_confidence(image, model_path=MODEL_PATH):
    digits, conf = predict_digits(image, model_path)
    return "".join(str(int(d)) for d in digits), float(conf.min())


if __name__ == "__main__":
    import sys
    for path in sys.argv[1:]:
        text, conf = solve_with_confidence(path)
        print(path, "->", text, f"(اطمینان {conf:.2f})")
