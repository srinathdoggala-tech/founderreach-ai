from __future__ import annotations

from io import BytesIO

from docx import Document

from app.profile.resume_parser import ResumeParseError, parse_resume


def _resume_docx() -> bytes:
    doc = Document()
    doc.add_paragraph("Alex Green")
    doc.add_paragraph("alex@example.test | Bengaluru")
    doc.add_heading("Education", level=1)
    doc.add_paragraph("B.Tech Computer Science — Example Institute of Technology — 2026")
    doc.add_heading("Skills", level=1)
    doc.add_paragraph("Python, FastAPI, TypeScript, React, PostgreSQL")
    doc.add_heading("Projects", level=1)
    doc.add_paragraph("Campus Planner — Built a React and FastAPI scheduling application")
    doc.add_heading("Experience", level=1)
    doc.add_paragraph("Software Intern — Example Labs — 2025")
    doc.add_heading("Certifications", level=1)
    doc.add_paragraph("AWS Cloud Practitioner")
    doc.add_heading("Career Interests", level=1)
    doc.add_paragraph("Backend engineering, fintech")
    target = BytesIO()
    doc.save(target)
    return target.getvalue()


def test_docx_resume_parsing_is_deterministic_and_confidence_is_bounded():
    content = _resume_docx()
    first = parse_resume("candidate.DOCX", content)
    second = parse_resume("candidate.DOCX", content)

    assert first == second
    assert first["fields"]["full_name"] == "Alex Green"
    assert first["fields"]["college"] == "Example Institute of Technology"
    assert first["fields"]["graduation_year"] == "2026"
    assert {"Python", "FastAPI", "TypeScript", "React", "PostgreSQL"} <= set(first["fields"]["skills"])
    assert first["fields"]["projects"][0]["title"] == "Campus Planner"
    assert "Software Intern — Example Labs — 2025" in first["fields"]["experience"]
    assert "AWS Cloud Practitioner" in first["fields"]["certifications"]
    assert first["fields"]["career_interests"] == ["Backend engineering", "fintech"]
    assert all(0 <= value <= 1 for value in first["confidence"].values())


def test_resume_parser_rejects_unsupported_and_malformed_files():
    try:
        parse_resume("candidate.txt", b"Alex Green")
    except ResumeParseError as exc:
        assert "PDF or DOCX" in str(exc)
    else:
        raise AssertionError("unsupported extension should fail")

    try:
        parse_resume("broken.pdf", b"not a pdf")
    except ResumeParseError as exc:
        assert "could not be read" in str(exc)
    else:
        raise AssertionError("malformed PDF should fail safely")


def _build_minimal_pdf(lines: list[str]) -> bytes:
    """Create a valid uncompressed single-page PDF containing the given text lines."""
    escaped = []
    for idx, line in enumerate(lines):
        safe = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        dy = "740" if idx == 0 else "-18"
        if idx == 0:
            escaped.append(f"BT /F1 12 Tf 50 750 Td ({safe}) Tj")
        else:
            escaped.append(f"0 -18 Td ({safe}) Tj")
    stream_body = ("\n".join(escaped) + "\nET").encode("latin-1")
    objects = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream_body)} >> stream\n".encode("ascii") + stream_body + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)
    xref_start = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_start}\n%%EOF\n".encode("ascii"))
    return bytes(out)


def test_pdf_resume_parsing_via_api(client):
    pdf_bytes = _build_minimal_pdf([
        "Priya Nair",
        "priya@student.example.test | Bengaluru",
        "Education",
        "B.Tech Computer Science - IIIT Hyderabad - 2022 - 2026",
        "Skills: Python, FastAPI, PostgreSQL, Docker, React",
        "Projects",
        "LedgerSync - Built idempotent UPI settlement service",
        "Experience",
        "Backend Intern - TestFintech - Summer 2025",
        "Certifications",
        "Docker Certified Associate",
        "Career Interests",
        "Fintech, Backend engineering",
    ])
    response = client.post(
        "/api/profile/resume/parse",
        files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 200
    parsed = response.json()
    assert parsed["fields"]["full_name"] == "Priya Nair"
    assert parsed["fields"]["college"] == "IIIT Hyderabad"
    assert parsed["fields"]["graduation_year"] == "2026"
    assert {"Python", "FastAPI", "PostgreSQL", "Docker", "React"} <= set(parsed["fields"]["skills"])
    assert parsed["fields"]["projects"][0]["title"] == "LedgerSync"
    assert parsed["confidence"]["full_name"] > 0


def test_resume_parse_and_profile_fields_persist_after_manual_correction(client):
    response = client.post(
        "/api/profile/resume/parse",
        files={
            "file": (
                "candidate.docx",
                _resume_docx(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert response.status_code == 200
    parsed = response.json()
    fields = parsed["fields"]
    fields["full_name"] = "Alex Corrected"

    saved = client.put("/api/profile", json={**fields, "extraction_confidence": parsed["confidence"]})
    assert saved.status_code == 200
    reopened = client.get("/api/profile").json()
    assert reopened["full_name"] == "Alex Corrected"
    assert reopened["college"] == fields["college"]
    assert reopened["experience"] == fields["experience"]
    assert reopened["certifications"] == fields["certifications"]
    assert reopened["career_interests"] == fields["career_interests"]
    assert reopened["extraction_confidence"]["full_name"] > 0
