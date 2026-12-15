"""Validaciones de contenido y tamaño para archivos de recursos."""

import codecs
import zipfile

MAX_DOCUMENT_SIZE = 25 * 1024 * 1024
MAX_VIDEO_SIZE = 300 * 1024 * 1024
MAX_POPUP_IMAGE_SIZE = 5 * 1024 * 1024

DOCUMENT_TYPES = {
    "pdf": ("application/pdf",),
    "doc": ("application/msword",),
    "docx": (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    "ppt": ("application/vnd.ms-powerpoint",),
    "pptx": (
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ),
    "xls": ("application/vnd.ms-excel",),
    "xlsx": (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
    "txt": ("text/plain",),
    "png": ("image/png",),
    "jpg": ("image/jpeg",),
    "jpeg": ("image/jpeg",),
}

_OFFICE_CONTENTS = {
    "docx": "word/document.xml",
    "pptx": "ppt/presentation.xml",
    "xlsx": "xl/workbook.xml",
}


def _read_prefix(uploaded_file, size):
    position = uploaded_file.tell()
    try:
        uploaded_file.seek(0)
        return uploaded_file.read(size)
    finally:
        uploaded_file.seek(position)


def _valid_text_file(uploaded_file):
    decoder = codecs.getincrementaldecoder("utf-8")()
    position = uploaded_file.tell()
    try:
        uploaded_file.seek(0)
        for chunk in uploaded_file.chunks():
            if b"\x00" in chunk:
                return False
            decoder.decode(chunk)
        decoder.decode(b"", final=True)
        return True
    except UnicodeDecodeError:
        return False
    finally:
        uploaded_file.seek(position)


def _valid_office_file(uploaded_file, required_part):
    position = uploaded_file.tell()
    try:
        uploaded_file.seek(0)
        with zipfile.ZipFile(uploaded_file) as archive:
            parts = set(archive.namelist())
        return "[Content_Types].xml" in parts and required_part in parts
    except (OSError, ValueError, zipfile.BadZipFile):
        return False
    finally:
        uploaded_file.seek(position)


def _valid_document_content(uploaded_file, extension):
    if extension == "pdf":
        return b"%PDF-" in _read_prefix(uploaded_file, 1024)
    if extension in ("doc", "ppt", "xls"):
        return _read_prefix(uploaded_file, 8).startswith(
            b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
        )
    if extension in _OFFICE_CONTENTS:
        return _valid_office_file(uploaded_file, _OFFICE_CONTENTS[extension])
    if extension == "txt":
        return _valid_text_file(uploaded_file)
    if extension == "png":
        return _read_prefix(uploaded_file, 8).startswith(
            b"\x89PNG\r\n\x1a\n"
        )
    if extension in ("jpg", "jpeg"):
        return _read_prefix(uploaded_file, 3).startswith(b"\xff\xd8\xff")
    return False


def validate_document_upload(uploaded_file):
    """Rechaza documentos grandes, mal etiquetados o con contenido incompatible."""
    if uploaded_file.size > MAX_DOCUMENT_SIZE:
        raise ValueError("El documento supera el límite de 25 MB.")

    extension = uploaded_file.name.rsplit(".", 1)[-1].lower()
    expected_types = DOCUMENT_TYPES.get(extension)
    if not expected_types:
        raise ValueError(
            "Formato no permitido. Usa PDF, Office, texto, PNG o JPEG."
        )

    content_type = getattr(uploaded_file, "content_type", "") or ""
    if content_type not in ("", "application/octet-stream", *expected_types):
        raise ValueError("El tipo del archivo no coincide con su extensión.")
    if not _valid_document_content(uploaded_file, extension):
        raise ValueError("El contenido no corresponde a un archivo válido de ese formato.")


def validate_popup_image_upload(uploaded_file):
    """Acepta fotos PNG, JPEG o WebP de hasta 5 MB con contenido válido."""
    if uploaded_file.size > MAX_POPUP_IMAGE_SIZE:
        raise ValueError("La foto supera el límite de 5 MB.")

    extension = uploaded_file.name.rsplit(".", 1)[-1].lower()
    signatures = {
        "png": ("image/png", lambda: _read_prefix(uploaded_file, 8).startswith(b"\x89PNG\r\n\x1a\n")),
        "jpg": ("image/jpeg", lambda: _read_prefix(uploaded_file, 3).startswith(b"\xff\xd8\xff")),
        "jpeg": ("image/jpeg", lambda: _read_prefix(uploaded_file, 3).startswith(b"\xff\xd8\xff")),
        "webp": ("image/webp", lambda: _read_prefix(uploaded_file, 12)[8:12] == b"WEBP" and _read_prefix(uploaded_file, 4) == b"RIFF"),
    }
    expected = signatures.get(extension)
    if not expected:
        raise ValueError("Formato no permitido. Usa PNG, JPEG o WebP.")

    content_type = getattr(uploaded_file, "content_type", "") or ""
    expected_type, validate_signature = expected
    if content_type not in ("", "application/octet-stream", expected_type):
        raise ValueError("El tipo de la foto no coincide con su extensión.")
    if not validate_signature():
        raise ValueError("El contenido no corresponde a una foto válida.")


def _read_ebml_vint(data, position):
    if position >= len(data):
        return None
    first = data[position]
    marker = 0x80
    length = 1
    while length <= 8 and not first & marker:
        marker >>= 1
        length += 1
    if length > 8 or position + length > len(data):
        return None

    value = first & (marker - 1)
    for byte in data[position + 1:position + length]:
        value = (value << 8) | byte
    return length, value


def _is_webm_file(uploaded_file):
    data = _read_prefix(uploaded_file, 4096)
    if not data.startswith(b"\x1a\x45\xdf\xa3"):
        return False

    header_size = _read_ebml_vint(data, 4)
    if not header_size:
        return False
    size_length, header_payload_size = header_size
    header_start = 4 + size_length
    header_end = header_start + header_payload_size
    if header_end + 4 > len(data):
        return False

    position = header_start
    doc_type_is_webm = False
    while position < header_end:
        element_id = _read_ebml_vint(data, position)
        if not element_id:
            return False
        id_length, _ = element_id
        if id_length > 4:
            return False
        raw_element_id = data[position:position + id_length]
        position += id_length

        element_size = _read_ebml_vint(data, position)
        if not element_size:
            return False
        size_length, element_payload_size = element_size
        position += size_length
        element_end = position + element_payload_size
        if element_end > header_end:
            return False
        if raw_element_id == b"\x42\x82":
            doc_type_is_webm = data[position:element_end] == b"webm"
        position = element_end

    return (
        doc_type_is_webm
        and data[header_end:header_end + 4] == b"\x18\x53\x80\x67"
    )


def validate_video_upload(uploaded_file):
    """Exige un WebM real dentro del límite que acepta el almacenamiento."""
    if uploaded_file.size > MAX_VIDEO_SIZE:
        raise ValueError("El video convertido supera el límite de 300 MB.")

    extension = uploaded_file.name.rsplit(".", 1)[-1].lower()
    content_type = getattr(uploaded_file, "content_type", "") or ""
    if extension != "webm" or content_type not in (
        "",
        "application/octet-stream",
        "video/webm",
    ):
        raise ValueError("El video subido debe estar convertido a formato WebM.")
    if not _is_webm_file(uploaded_file):
        raise ValueError("El contenido no corresponde a un archivo WebM válido.")
