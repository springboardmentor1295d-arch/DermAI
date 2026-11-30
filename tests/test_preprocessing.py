
from io import BytesIO

import numpy as np
import pytest
from PIL import Image

from dermai.preprocessing import preprocess_image


def make_image(mode="RGB", size=(100, 80)):
    image = Image.new(mode, size, color=100)
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_preprocessing_returns_expected_shape_and_range():
    result = preprocess_image(make_image())

    assert result.shape == (224, 224, 3)
    assert result.dtype == np.float32
    assert np.all(result >= 0.0)
    assert np.all(result <= 1.0)


def test_grayscale_image_is_converted_to_rgb():
    result = preprocess_image(make_image(mode="L"))

    assert result.shape == (224, 224, 3)


def test_custom_image_size_is_supported():
    result = preprocess_image(make_image(), image_size=(128, 128))

    assert result.shape == (128, 128, 3)


def test_invalid_image_is_rejected():
    with pytest.raises(ValueError, match="Unable to preprocess"):
        preprocess_image(b"not a valid image")


def test_invalid_image_size_is_rejected():
    with pytest.raises(ValueError, match="image_size"):
        preprocess_image(make_image(), image_size=(0, 224))
