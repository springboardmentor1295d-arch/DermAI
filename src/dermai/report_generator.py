"""ReportLab PDF reports for authorized DermAI case analyses."""

from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageOps
from reportlab.lib.enums import TA_CENTER
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image as ReportImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from dermai.dataset import CLASS_NAMES


DISCLAIMER = (
    "IMPORTANT MEDICAL DISCLAIMER: DermAI is an educational and research-oriented "
    "AI decision-support prototype. Its predictions are not a medical diagnosis "
    "and must not replace professional medical advice, examination or treatment. "
    "Model confidence scores are not clinically calibrated probabilities. Please "
    "consult a qualified dermatologist for medical evaluation."
)

BLUE = colors.HexColor("#315AA8")
LIGHT_BLUE = colors.HexColor("#EAF1FC")
LIGHT_GREY = colors.HexColor("#F4F6F9")
GREY = colors.HexColor("#687386")


def _value(value: Any, fallback: str = "Not available") -> str:
    return fallback if value is None or value == "" else str(value)


def _paragraph(text: Any, style: ParagraphStyle) -> Paragraph:
    safe_text = _value(text).replace("&", "&amp;").replace("<", "&lt;")
    return Paragraph(safe_text, style)


def _pil_buffer(image: Image.Image, format_name: str = "PNG") -> BytesIO:
    buffer = BytesIO()
    image.save(buffer, format=format_name)
    buffer.seek(0)
    return buffer


def _report_image(source: Any, width: float, height: float | None = None) -> ReportImage:
    image = ReportImage(source, width=width, height=height)
    image.hAlign = "LEFT"
    return image


def _fit_image(path: Path, max_width: float, max_height: float) -> ReportImage:
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
        ratio = image.height / image.width
        return _report_image(
            _pil_buffer(image),
            image.width,
            image.width * ratio,
        )


def _annotated_image(
    image_path: Path,
    lesion: dict[str, Any],
    max_width: float,
    max_height: float,
) -> ReportImage | None:
    bbox = lesion.get("bbox")
    image_size = lesion.get("image_size")
    if not bbox or not image_size or len(bbox) != 4 or len(image_size) != 2:
        return None

    with Image.open(image_path) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
        source_width, source_height = image.size
        detector_width, detector_height = image_size
        scale_x = source_width / detector_width
        scale_y = source_height / detector_height
        x, y, width, height = bbox
        draw = ImageDraw.Draw(image)
        draw.rectangle(
            (
                x * scale_x,
                y * scale_y,
                (x + width) * scale_x,
                (y + height) * scale_y,
            ),
            outline="#E05252",
            width=max(2, round(source_width / 180)),
        )
        return _report_image(
            _pil_buffer(image),
            source_width,
            source_height,
        )


def _section_title(title: str, styles: dict[str, ParagraphStyle]) -> Paragraph:
    return Paragraph(title, styles["Section"])


def generate_pdf_report(
    *,
    case: dict[str, Any],
    prediction: dict[str, Any] | None,
    quality: dict[str, Any] | None,
    lesion: dict[str, Any] | None,
    image_path: Path,
    patient_identifier: str,
    gradcam: Image.Image | None = None,
) -> bytes:
    """Build a PDF from the actual stored case and analysis results."""

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"DermAI Report {case['case_id']}",
        author="DermAI",
        pageCompression=0,
    )
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="Brand",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=24,
            textColor=BLUE,
            alignment=TA_CENTER,
            spaceAfter=3 * mm,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Subtitle",
            parent=styles["Normal"],
            fontSize=14,
            leading=18,
            textColor=colors.HexColor("#263A63"),
            alignment=TA_CENTER,
            spaceAfter=5 * mm,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Section",
            parent=styles["Heading2"],
            fontSize=12,
            leading=15,
            textColor=BLUE,
            spaceBefore=5 * mm,
            spaceAfter=2 * mm,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BodySmall",
            parent=styles["BodyText"],
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#263238"),
        )
    )
    styles.add(
        ParagraphStyle(
            name="Disclaimer",
            parent=styles["BodyText"],
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#5D2424"),
        )
    )

    story: list[Any] = [
        Paragraph("DermAI", styles["Brand"]),
        Paragraph("Skin Image Analysis Report", styles["Subtitle"]),
        Table(
            [
                ["Generated", datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M %Z")],
                ["Case ID", _value(case.get("case_id"))],
            ],
            colWidths=[35 * mm, 125 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), LIGHT_BLUE),
                    ("TEXTCOLOR", (0, 0), (0, -1), BLUE),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("FONTNAME", (1, 0), (1, -1), "Helvetica"),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D7E0EF")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            ),
        ),
    ]

    story.append(_section_title("Patient and Case Information", styles))
    story.append(
        Table(
            [
                ["Patient identifier", patient_identifier],
                ["Case ID", _value(case.get("case_id"))],
                ["Upload date", _value(case.get("created_at"))],
                ["Image format", _value(case.get("image_format"))],
                ["Image dimensions", f"{_value(case.get('width'))} x {_value(case.get('height'))}"],
                ["Case status", _value(case.get("status"))],
            ],
            colWidths=[42 * mm, 118 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), LIGHT_GREY),
                    ("TEXTCOLOR", (0, 0), (0, -1), GREY),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E0E4EA")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            ),
        )
    )

    story.append(_section_title("Original Uploaded Image", styles))
    story.append(_fit_image(image_path, 160 * mm, 92 * mm))

    story.append(_section_title("AI Prediction Results", styles))
    if prediction:
        confidence = prediction.get("confidence")
        confidence_text = (
            f"{float(confidence) * 100:.2f}%" if confidence is not None else "Not available"
        )
        prediction_rows = [
            ["Predicted class", _value(prediction.get("predicted_class"))],
            ["Model confidence", confidence_text],
            ["Model", _value(prediction.get("model_name"))],
            ["Interpretation", "Model output only; not a confirmed diagnosis."],
        ]
        probabilities = prediction.get("probabilities") or prediction.get(
            "class_probabilities"
        )
        if isinstance(probabilities, dict):
            prediction_rows.extend(
                [
                    ["Class probabilities", ""],
                    *[
                        [name, f"{float(probabilities[name]) * 100:.2f}%"]
                        for name in CLASS_NAMES
                        if name in probabilities
                    ],
                ]
            )
        elif isinstance(probabilities, (list, tuple)) and len(probabilities) == len(
            CLASS_NAMES
        ):
            prediction_rows.extend(
                [
                    ["Class probabilities", ""],
                    *[
                        [name, f"{float(probability) * 100:.2f}%"]
                        for name, probability in zip(CLASS_NAMES, probabilities)
                    ],
                ]
            )
        else:
            prediction_rows.append(
                ["Class probabilities", "Not stored for this case."]
            )
    else:
        prediction_rows = [["Prediction", "No prediction is stored for this case."]]
    story.append(
        Table(
            prediction_rows,
            colWidths=[52 * mm, 108 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), LIGHT_GREY),
                    ("TEXTCOLOR", (0, 0), (0, -1), GREY),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E0E4EA")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            ),
        )
    )

    story.append(_section_title("Image Quality Assessment", styles))
    quality_rows = [
        ["Brightness", _value(quality.get("brightness")) if quality else "Not available"],
        ["Contrast", _value(quality.get("contrast")) if quality else "Not available"],
        ["Blur score", _value(quality.get("blur_score")) if quality else "Not available"],
        ["Overall status", "Screened" if quality and quality.get("readable") else "Not available"],
        [
            "Warnings",
            ", ".join(quality.get("flags", [])) if quality and quality.get("flags") else "None reported",
        ],
    ]
    story.append(
        Table(
            quality_rows,
            colWidths=[52 * mm, 108 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), LIGHT_GREY),
                    ("TEXTCOLOR", (0, 0), (0, -1), GREY),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E0E4EA")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            ),
        )
    )

    story.append(_section_title("Lesion Localization", styles))
    lesion_status = _value(lesion.get("status")) if lesion else "Not available"
    lesion_rows = [
        ["Status", lesion_status],
        ["Method", _value(lesion.get("method")) if lesion else "Not available"],
        [
            "Bounding box",
            _value(lesion.get("bbox")) if lesion and lesion.get("bbox") else "Not available",
        ],
    ]
    story.append(
        Table(
            lesion_rows,
            colWidths=[52 * mm, 108 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), LIGHT_GREY),
                    ("TEXTCOLOR", (0, 0), (0, -1), GREY),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E0E4EA")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            ),
        )
    )
    annotated = _annotated_image(image_path, lesion or {}, 160 * mm, 75 * mm)
    if annotated:
        story.extend([Spacer(1, 3 * mm), annotated])
    story.append(
        Paragraph(
            "Lesion localization is experimental and not clinically validated.",
            styles["BodySmall"],
        )
    )

    story.append(_section_title("Grad-CAM Explainability", styles))
    if gradcam is not None:
        gradcam_buffer = BytesIO()
        gradcam_image = ImageOps.exif_transpose(gradcam).convert("RGB")
        gradcam_image.thumbnail((160 * mm, 92 * mm), Image.Resampling.LANCZOS)
        gradcam_buffer = _pil_buffer(gradcam_image)
        story.extend(
            [
                _report_image(
                    gradcam_buffer,
                    gradcam_image.width,
                    gradcam_image.height,
                ),
                Spacer(1, 2 * mm),
            ]
        )
    else:
        story.append(Paragraph("Grad-CAM visualization is not available.", styles["BodySmall"]))
    story.append(
        Paragraph(
            "Grad-CAM highlights image regions influencing the model prediction. "
            "It is not proof of disease and is not a clinically validated explanation.",
            styles["BodySmall"],
        )
    )

    story.append(_section_title("Disclaimer", styles))
    story.append(
        Table(
            [[Paragraph(DISCLAIMER, styles["Disclaimer"])]],
            colWidths=[160 * mm],
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF1F1")),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#D98A8A")),
                    ("PADDING", (0, 0), (-1, -1), 9),
                ]
            ),
        )
    )

    document.build(story)
    return buffer.getvalue()
