from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from io import BytesIO
from weasyprint import HTML
from weasyprint.urls import default_url_fetcher
import anyio
import tempfile
import zipfile
from pathlib import Path
import os
import time

# ======================================================
# Configuration (aligned with frontend constraints)
# ======================================================

HTML_MAX_CHARS = int(os.environ.get("HTML_MAX_CHARS", 50_000_000))
MAX_ZIP_BYTES = int(os.environ.get("MAX_ZIP_BYTES", 50_000_000))
MAX_ZIP_UNCOMPRESSED = int(os.environ.get("MAX_ZIP_UNCOMPRESSED", 1_000 * 1024 * 1024))
PDF_TIMEOUT_SECONDS = float(os.environ.get("PDF_TIMEOUT_SECONDS", 60.0))

ALLOWED_ORIGINS = [
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:8080",
]

# ======================================================
# FastAPI application
# ======================================================

app = FastAPI(title="WeasyPrint PDF API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ======================================================
# Request models
# ======================================================

class PDFRequest(BaseModel):
    """Request payload for HTML → PDF generation."""
    html: str
    base_url: str | None = None


# ======================================================
# Utility helpers
# ======================================================

def api_error(status: int, message: str):
    """Raise a consistent API error response."""
    raise HTTPException(status_code=status, detail={"error": message})


async def generate_pdf_async(html: HTML) -> bytes:
    """
    Run WeasyPrint PDF generation in a worker thread
    with a hard timeout (AnyIO 3.x compatible).
    """
    try:
        with anyio.fail_after(PDF_TIMEOUT_SECONDS):
            return await anyio.to_thread.run_sync(html.write_pdf)
    except TimeoutError:
        raise


def safe_url_fetcher(url: str):
    """
    Restrict WeasyPrint from fetching external resources
    (prevents SSRF and remote asset loading).
    """
    if url.startswith(("http://", "https://")):
        raise ValueError("External URLs are not allowed")
    return default_url_fetcher(url)


def safe_extract_zip(zfile: zipfile.ZipFile, dest_dir: Path):
    """
    Safely extract a ZIP archive while preventing:
    - Path traversal
    - Zip bombs
    """
    total_uncompressed = sum(i.file_size for i in zfile.infolist())
    if total_uncompressed > MAX_ZIP_UNCOMPRESSED:
        raise ValueError("ZIP uncompressed size too large")

    for member in zfile.namelist():
        member_path = Path(member)
        if member_path.is_absolute():
            raise ValueError("Absolute paths not allowed in zip")

        target_path = (dest_dir / member_path).resolve()
        if not str(target_path).startswith(str(dest_dir.resolve())):
            raise ValueError("Zip contains files outside destination directory")

    zfile.extractall(dest_dir)


def find_html_entry(extract_path: Path) -> Path:
    """
    Determine the HTML entry point inside an extracted ZIP.
    """
    html_files = [
        p for p in extract_path.rglob("*")
        if p.is_file() and p.suffix.lower() in (".html", ".htm")
    ]

    if not html_files:
        api_error(400, "No HTML files found in the ZIP archive")

    def is_index(p: Path) -> bool:
        return p.name.lower() in ("index.html", "index.htm")

    top_level_index = next(
        (p for p in html_files if is_index(p) and p.parent == extract_path),
        None,
    )

    if top_level_index:
        return top_level_index

    index_any = [p for p in html_files if is_index(p)]
    if index_any:
        return min(index_any, key=lambda p: len(p.relative_to(extract_path).parts))

    return min(html_files, key=lambda p: len(p.relative_to(extract_path).parts))


# ======================================================
# Routes
# ======================================================

@app.get("/health")
def health():
    """Healthcheck endpoint."""
    return {"status": "ok"}


@app.post("/api/pdf")
async def html_to_pdf(payload: PDFRequest):
    """Convert raw HTML content into a PDF."""
    if not payload.html or not payload.html.strip():
        api_error(400, "`html` is required")

    if len(payload.html) > HTML_MAX_CHARS:
        api_error(400, "HTML content too large")

    start = time.time()

    try:
        html = HTML(
            string=payload.html,
            base_url=payload.base_url,
            url_fetcher=safe_url_fetcher,
        )

        pdf_bytes = await generate_pdf_async(html)

        return StreamingResponse(
            BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={
                "Content-Disposition": "attachment; filename=document.pdf",
                "X-Render-Time-ms": str(int((time.time() - start) * 1000)),
                "X-PDF-Size": str(len(pdf_bytes)),
            },
        )

    except TimeoutError:
        api_error(504, "PDF generation timeout")
    except Exception as e:
        api_error(500, str(e))


@app.post("/api/pdf-zip")
async def zip_to_pdf(file: UploadFile = File(...)):
    """Convert a ZIP archive into a PDF."""
    if not file.filename or not file.filename.lower().endswith(".zip"):
        api_error(400, "Uploaded file must be a .zip")

    tmp_path: Path | None = None
    start = time.time()

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".zip") as tmp:
            tmp_path = Path(tmp.name)
            contents = await file.read()

            if len(contents) > MAX_ZIP_BYTES:
                api_error(400, "ZIP file is too large")

            tmp.write(contents)

        with zipfile.ZipFile(tmp_path) as zf:
            with tempfile.TemporaryDirectory() as extract_dir:
                extract_path = Path(extract_dir)
                safe_extract_zip(zf, extract_path)

                entry = find_html_entry(extract_path)

                html = HTML(
                    filename=str(entry),
                    base_url=str(entry.parent),
                    url_fetcher=safe_url_fetcher,
                )

                pdf_bytes = await generate_pdf_async(html)

                return StreamingResponse(
                    BytesIO(pdf_bytes),
                    media_type="application/pdf",
                    headers={
                        "Content-Disposition": f"attachment; filename={Path(file.filename).stem}.pdf",
                        "X-Render-Time-ms": str(int((time.time() - start) * 1000)),
                        "X-PDF-Size": str(len(pdf_bytes)),
                    },
                )

    except zipfile.BadZipFile:
        api_error(400, "Invalid ZIP file")
    except TimeoutError:
        api_error(504, "PDF generation timeout")
    except HTTPException:
        raise
    except Exception as e:
        api_error(500, str(e))
    finally:
        if tmp_path:
            tmp_path.unlink(missing_ok=True)
