from __future__ import annotations

import io
import re
from pathlib import PurePath
from typing import Any


MAX_RESUME_BYTES = 10 * 1024 * 1024

SKILL_TERMS = (
    "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "Go", "Rust", "Kotlin", "Swift",
    "SQL", "PostgreSQL", "MySQL", "SQLite", "MongoDB", "Redis", "FastAPI", "Django", "Flask",
    "React", "Next.js", "Node.js", "Express", "Spring Boot", "HTML", "CSS", "Tailwind", "Tailwind CSS",
    "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Git", "GitHub", "Linux", "Machine Learning",
    "Deep Learning", "NLP", "PyTorch", "TensorFlow", "Scikit-learn", "LangChain", "Pandas", "NumPy",
    "Data Analysis", "Figma", "Excel", "Power BI", "Tableau", "REST APIs", "GraphQL", "CI/CD",
    "Microservices", "Prisma", "Agile", "Communication", "Project Management",
)

SECTION_ALIASES = {
    "education": {"education", "academic background", "academics", "qualifications"},
    "skills": {"skills", "technical skills", "core competencies", "competencies"},
    "projects": {"projects", "selected projects", "personal projects", "academic projects"},
    "experience": {"experience", "work experience", "employment", "internships", "professional experience"},
    "certifications": {"certifications", "certificates", "licenses and certifications"},
    "career_interests": {"interests", "career interests", "areas of interest", "professional interests"},
}

HEADING_TO_SECTION = {heading: section for section, headings in SECTION_ALIASES.items() for heading in headings}


class ResumeParseError(ValueError):
    """A safe, user-displayable resume parsing error."""


def _extract_text(filename: str, content: bytes) -> str:
    extension = PurePath(filename or "").suffix.lower()
    if extension == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content), strict=False)
            pages = [page.extract_text() or "" for page in reader.pages]
            return "\n".join(pages)
        except Exception as exc:  # parser errors vary by malformed PDF
            raise ResumeParseError("This PDF could not be read. Try saving it again or upload a DOCX file.") from exc
    if extension == ".docx":
        try:
            from docx import Document

            document = Document(io.BytesIO(content))
            pieces = [paragraph.text for paragraph in document.paragraphs]
            for table in document.tables:
                for row in table.rows:
                    pieces.append(" | ".join(cell.text for cell in row.cells))
            return "\n".join(pieces)
        except Exception as exc:
            raise ResumeParseError("This DOCX file could not be read. Try saving it again as a .docx file.") from exc
    raise ResumeParseError("Unsupported file type. Upload a PDF or DOCX resume.")


def _clean_lines(text: str) -> list[str]:
    lines = []
    for raw in text.replace("\u00a0", " ").splitlines():
        line = re.sub(r"\s+", " ", raw).strip(" \t•*-–—")
        if line:
            lines.append(line)
    return lines


def _heading(line: str) -> str | None:
    stripped = line.split(":", 1)[0] if ":" in line else line
    normalized = re.sub(r"[^a-z ]", "", stripped.lower()).strip()
    return HEADING_TO_SECTION.get(normalized)


def _sections(lines: list[str]) -> dict[str, list[str]]:
    result = {name: [] for name in SECTION_ALIASES}
    current: str | None = None
    for line in lines:
        detected = _heading(line)
        if detected:
            current = detected
            if ":" in line:
                remainder = line.split(":", 1)[1].strip()
                if remainder:
                    result[current].append(remainder)
            continue
        if current:
            result[current].append(line)
    return result


def _items(lines: list[str], *, split_commas: bool = False) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for line in lines:
        separators = r"\s*[|•]\s*"
        if split_commas:
            separators = r"\s*(?:[|•]|[,;])\s*"
        for part in re.split(separators, line):
            value = part.strip(" ,;.")
            key = value.casefold()
            if value and key not in seen:
                seen.add(key)
                result.append(value[:500])
    return result[:30]


def _projects(lines: list[str]) -> list[dict[str, str]]:
    projects: list[dict[str, str]] = []
    for line in _items(lines):
        url_match = re.search(r"(https?://\S+)", line, flags=re.I)
        proj_url = url_match.group(1).rstrip(").,;") if url_match else ""
        cleaned = line.replace(url_match.group(1), "").strip(" ,;|-") if url_match else line
        match = re.match(r"^(.{2,100}?)(?:\s+[|:–—-]\s+)(.{1,400})$", cleaned)
        projects.append({
            "title": (match.group(1).strip() if match else cleaned[:100]),
            "summary": (match.group(2).strip() if match else ""),
            "url": proj_url,
        })
    return projects[:20]


def parse_resume(filename: str, content: bytes) -> dict[str, Any]:
    if not content:
        raise ResumeParseError("The uploaded file is empty.")
    if len(content) > MAX_RESUME_BYTES:
        raise ResumeParseError("Resume is too large. Maximum upload size is 10 MB.")

    text = _extract_text(filename, content)
    lines = _clean_lines(text)
    if not lines:
        raise ResumeParseError("No readable text was found. Scanned PDFs need OCR and cannot be parsed locally yet.")

    sections = _sections(lines)
    full_name = ""
    for line in lines[:12]:
        if "@" in line or re.search(r"\d{5,}", line) or _heading(line):
            continue
        if 2 <= len(line.split()) <= 5 and not re.search(r"resume|curriculum vitae|cv", line, re.I):
            full_name = line[:120]
            break

    education_lines = _items(sections["education"])
    if not education_lines:
        education_lines = [
            line for line in lines[:20]
            if re.search(
                r"\b(b\.?tech|b\.?e\.?|bachelor|master|m\.?tech|ph\.?d|bsc|m\.?sc|bca|mca|mba|diploma|university|college|institute|iit|nit|iiit|bits|vit)\b",
                line,
                re.I,
            )
        ][:5]
    education_text = " ".join(education_lines)
    education_parts = [part.strip() for line in education_lines for part in re.split(r"\s*(?:\||[–—]|-{1,2}|,)\s*", line) if part.strip()]
    college_match = next((
        part for part in education_parts
        if re.search(r"\b(university|college|institute|iit|nit|iiit|bits|vit|school of)\b", part, re.I)
    ), "")
    degree_match = next((
        part for part in education_parts
        if re.search(r"\b(b\.?tech|b\.?e\.?|bachelor|master|m\.?tech|ph\.?d|bsc|m\.?sc|bca|mca|mba|diploma)\b", part, re.I)
    ), "")
    years = re.findall(r"\b(19\d{2}|20\d{2})\b", education_text)
    graduation_year = years[-1] if years else ""
    skills_text = " ".join(sections["skills"] or lines)
    found_skills = [term for term in SKILL_TERMS if re.search(rf"(?<![\w+#.]){re.escape(term)}(?![\w+#.])", skills_text, re.I)]

    extracted = {
        "full_name": full_name,
        "email": next(iter(re.findall(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", text, re.I)), ""),
        "college": college_match,
        "degree": degree_match,
        "graduation_year": graduation_year,
        "education_history": education_lines,
        "skills": found_skills,
        "projects": _projects(sections["projects"]),
        "experience": _items(sections["experience"]),
        "certifications": _items(sections["certifications"]),
        "career_interests": _items(sections["career_interests"], split_commas=True),
    }

    confidence = {
        "full_name": 0.7 if full_name else 0.0,
        "email": 0.9 if extracted["email"] else 0.0,
        "college": 0.75 if college_match else 0.0,
        "degree": 0.75 if degree_match else 0.0,
        "graduation_year": 0.8 if graduation_year else 0.0,
        "education_history": 0.65 if education_lines else 0.0,
        "skills": 0.75 if found_skills else 0.0,
        "projects": 0.65 if extracted["projects"] else 0.0,
        "experience": 0.65 if extracted["experience"] else 0.0,
        "certifications": 0.65 if extracted["certifications"] else 0.0,
        "career_interests": 0.6 if extracted["career_interests"] else 0.0,
    }
    return {"fields": extracted, "confidence": confidence}
