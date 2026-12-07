import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { loadSampleProfile, parseResume, recomputeMatches, updateProfile } from "../../api/client";
import type { NavTabId, ProjectEntry, StudentProfile } from "../../api/types";

interface MyProfilePanelProps {
  profile: StudentProfile | null;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: NavTabId) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const SECTORS = [
  "Fintech",
  "AI & Developer Tools",
  "SaaS & Workflow",
  "HealthTech",
  "ClimateTech & EV",
  "EdTech & Upskilling",
  "Logistics & Commerce",
  "Cybersecurity",
];

const STAGES = ["Pre-Seed", "Seed", "Series A", "Series B"];

export function MyProfilePanel({ profile, onRefresh, onNavigate, onNotify }: MyProfilePanelProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [college, setCollege] = useState("");
  const [degree, setDegree] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [targetRolesText, setTargetRolesText] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [preferredSectors, setPreferredSectors] = useState<string[]>([]);
  const [preferredStages, setPreferredStages] = useState<string[]>([]);
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [availability, setAvailability] = useState("Immediate · 6 months internship");
  const [bio, setBio] = useState("");
  const [offerPitch, setOfferPitch] = useState("");
  const [tone, setTone] = useState("Concise & Technical");
  const [signature, setSignature] = useState("");
  const [projects, setProjects] = useState<ProjectEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [parsingResume, setParsingResume] = useState(false);
  const [educationHistoryText, setEducationHistoryText] = useState("");
  const [experienceText, setExperienceText] = useState("");
  const [certificationsText, setCertificationsText] = useState("");
  const [careerInterestsText, setCareerInterestsText] = useState("");
  const [extractionConfidence, setExtractionConfidence] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || "");
    setEmail(profile.email || "");
    setCollege(profile.college || "");
    setDegree(profile.degree || "");
    setGraduationYear(profile.graduation_year || "");
    setCity(profile.city || "Bengaluru");
    setTargetRolesText((profile.target_roles || []).join(", "));
    setSkillsText((profile.skills || []).join(", "));
    setPreferredSectors(profile.preferred_sectors || []);
    setPreferredStages(profile.preferred_stages || []);
    setGithubUrl(profile.github_url || "");
    setLinkedinUrl(profile.linkedin_url || "");
    setPortfolioUrl(profile.portfolio_url || "");
    setAvailability(profile.availability || "Immediate · 6 months internship");
    setBio(profile.bio || "");
    setOfferPitch(profile.offer_pitch || "");
    setTone(profile.tone || "Concise & Technical");
    setSignature(profile.signature || "");
    setProjects(profile.projects || []);
    setEducationHistoryText((profile.education_history || []).join("\n"));
    setExperienceText((profile.experience || []).join("\n"));
    setCertificationsText((profile.certifications || []).join("\n"));
    setCareerInterestsText((profile.career_interests || []).join("\n"));
    setExtractionConfidence(profile.extraction_confidence || {});
  }, [profile]);

  const splitCsv = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const splitLines = (raw: string) => raw.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

  const confidenceBadge = (key: string) => {
    const score = extractionConfidence[key];
    if (typeof score !== "number" || score <= 0) return null;
    const pct = Math.round(score * 100);
    return (
      <span className={`fr-pill ${pct >= 80 ? "fr-pill-green" : "fr-pill-amber"}`} style={{ marginLeft: 6, fontSize: 11 }}>
        {pct}% extracted
      </span>
    );
  };

  const handleParseResume = async () => {
    if (!resumeFile) {
      onNotify("Choose a PDF or DOCX resume first.", true);
      return;
    }
    setParsingResume(true);
    try {
      const result = await parseResume(resumeFile);
      const fields = result.fields;
      if (fields.full_name) setFullName(fields.full_name);
      if (fields.email) setEmail(fields.email);
      if (fields.college) setCollege(fields.college);
      if (fields.degree) setDegree(fields.degree);
      if (fields.graduation_year) setGraduationYear(fields.graduation_year);
      if (fields.skills) setSkillsText(fields.skills.join(", "));
      if (fields.projects) setProjects(fields.projects);
      if (fields.education_history) setEducationHistoryText(fields.education_history.join("\n"));
      if (fields.experience) setExperienceText(fields.experience.join("\n"));
      if (fields.certifications) setCertificationsText(fields.certifications.join("\n"));
      if (fields.career_interests) setCareerInterestsText(fields.career_interests.join("\n"));
      setExtractionConfidence(result.confidence || {});
      onNotify("Resume parsed locally. Review and correct the fields, then save your profile.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not parse this resume", true);
    } finally {
      setParsingResume(false);
    }
  };

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName,
        email,
        college,
        degree,
        graduation_year: graduationYear,
        city,
        target_roles: splitCsv(targetRolesText),
        preferred_sectors: preferredSectors,
        preferred_stages: preferredStages,
        skills: splitCsv(skillsText),
        projects,
        education_history: splitLines(educationHistoryText),
        experience: splitLines(experienceText),
        certifications: splitLines(certificationsText),
        career_interests: splitLines(careerInterestsText),
        extraction_confidence: extractionConfidence,
        github_url: githubUrl,
        linkedin_url: linkedinUrl,
        portfolio_url: portfolioUrl,
        availability,
        bio,
        offer_pitch: offerPitch,
        tone,
        signature,
      });
      await recomputeMatches();
      await onRefresh();
      onNotify("Profile saved, outreach signature synced, and founder match scores updated.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save profile", true);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSample = async () => {
    setSaving(true);
    try {
      await loadSampleProfile();
      await recomputeMatches();
      await onRefresh();
      onNotify("Loaded sample Indian CS student profile (Arjun Sharma · NITK Surathkal).");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load sample profile", true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fr-stack">
      <div className="fr-banner fr-banner-violet">
        <div>
          <strong>Profile Completeness: {profile?.completeness_score ?? 0}%</strong> — Updating your student profile
          automatically powers deterministic founder matching and pre-fills your cold-email pitch and signature.
        </div>
        <div className="fr-row">
          <button type="button" className="fr-btn fr-btn-sm" onClick={handleLoadSample} disabled={saving}>
            Load Sample Student Profile
          </button>
          <button type="button" className="fr-btn fr-btn-soft fr-btn-sm" onClick={() => onNavigate("matches")}>
            Go to Matches
          </button>
        </div>
      </div>

      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Resume Upload &amp; Local Extraction</h3>
            <p className="fr-card-sub">PDF and DOCX text is parsed on the server with local open-source libraries. The file is not retained or sent to an AI provider.</p>
          </div>
        </div>
        <div className="fr-row">
          <input
            className="fr-input"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
            aria-label="Upload a PDF or DOCX resume"
          />
          <button type="button" className="fr-btn fr-btn-primary" onClick={handleParseResume} disabled={parsingResume || saving}>
            {parsingResume ? "Extracting…" : "Extract Profile Fields"}
          </button>
          {resumeFile && <span className="fr-card-sub">{resumeFile.name}</span>}
        </div>
        {Object.keys(extractionConfidence).length > 0 && (
          <div className="fr-row" style={{ marginTop: 12, flexWrap: "wrap" }}>
            {Object.entries(extractionConfidence).filter(([, value]) => value > 0).map(([field, value]) => (
              <span className="fr-pill fr-pill-violet" key={field}>
                {field.replace(/_/g, " ")}: {Math.round(value * 100)}% confidence
              </span>
            ))}
          </div>
        )}
      </section>

      <form className="fr-stack" onSubmit={handleSave}>
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Student &amp; Job-Seeker Identity</h3>
              <p className="fr-card-sub">Used for founder intros, role alignment, and hub location fit.</p>
            </div>
          </div>

          <div className="fr-grid-3">
            <label className="fr-field">
              <span className="fr-label">Full Name{confidenceBadge("full_name")}</span>
              <input className="fr-input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Arjun Sharma" />
            </label>
            <label className="fr-field">
              <span className="fr-label">Student / Contact Email{confidenceBadge("email")}</span>
              <input className="fr-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. arjun@student.example.test" />
            </label>
            <label className="fr-field">
              <span className="fr-label">Preferred Indian City / Hub</span>
              <select className="fr-select" value={city} onChange={(e) => setCity(e.target.value)}>
                {["Bengaluru", "Mumbai", "Delhi NCR", "Hyderabad", "Pune", "Chennai", "Remote India"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="fr-field">
              <span className="fr-label">College / University{confidenceBadge("college")}</span>
              <input className="fr-input" value={college} onChange={(e) => setCollege(e.target.value)} placeholder="e.g. NIT Karnataka, IIIT Hyderabad" />
            </label>
            <label className="fr-field">
              <span className="fr-label">Degree &amp; Branch{confidenceBadge("degree")}</span>
              <input className="fr-input" value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="e.g. B.Tech Computer Science" />
            </label>
            <label className="fr-field">
              <span className="fr-label">Graduation Year{confidenceBadge("graduation_year")}</span>
              <input className="fr-input" value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)} placeholder="e.g. 2026" />
            </label>
          </div>
        </section>

        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Skills, Target Roles &amp; Startup Preferences</h3>
              <p className="fr-card-sub">Matched deterministically against startup tech stacks and hiring needs.</p>
            </div>
          </div>

          <div className="fr-grid-2">
            <label className="fr-field">
              <span className="fr-label">Target Roles (comma-separated)</span>
              <input
                className="fr-input"
                value={targetRolesText}
                onChange={(e) => setTargetRolesText(e.target.value)}
                placeholder="Full-Stack Intern, Backend Engineering Intern, AI Engineering Intern"
              />
            </label>
            <label className="fr-field">
              <span className="fr-label">Core Technical Skills (comma-separated){confidenceBadge("skills")}</span>
              <input
                className="fr-input"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Python, FastAPI, TypeScript, React, PostgreSQL, Docker"
              />
            </label>
          </div>

          <div className="fr-grid-2" style={{ marginTop: 14 }}>
            <label className="fr-field">
              <span className="fr-label">Education Details (one entry per line){confidenceBadge("education_history")}</span>
              <textarea className="fr-textarea" value={educationHistoryText} onChange={(e) => setEducationHistoryText(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Experience (one role per line){confidenceBadge("experience")}</span>
              <textarea className="fr-textarea" value={experienceText} onChange={(e) => setExperienceText(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Certifications (one per line){confidenceBadge("certifications")}</span>
              <textarea className="fr-textarea" value={certificationsText} onChange={(e) => setCertificationsText(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Career Interests (one per line){confidenceBadge("career_interests")}</span>
              <textarea className="fr-textarea" value={careerInterestsText} onChange={(e) => setCareerInterestsText(e.target.value)} />
            </label>
          </div>

          <div className="fr-grid-2" style={{ marginTop: 14 }}>
            <div className="fr-field">
              <span className="fr-label">Preferred Sectors</span>
              <div className="fr-row">
                {SECTORS.map((sector) => {
                  const active = preferredSectors.includes(sector);
                  return (
                    <button
                      key={sector}
                      type="button"
                      className={`fr-btn fr-btn-sm ${active ? "fr-btn-soft" : ""}`}
                      onClick={() => toggleItem(preferredSectors, sector, setPreferredSectors)}
                    >
                      {active ? "✓ " : ""}{sector}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="fr-field">
              <span className="fr-label">Preferred Startup Stages</span>
              <div className="fr-row">
                {STAGES.map((stage) => {
                  const active = preferredStages.includes(stage);
                  return (
                    <button
                      key={stage}
                      type="button"
                      className={`fr-btn fr-btn-sm ${active ? "fr-btn-soft" : ""}`}
                      onClick={() => toggleItem(preferredStages, stage, setPreferredStages)}
                    >
                      {active ? "✓ " : ""}{stage}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Proof-of-Work &amp; Outreach Positioning</h3>
              <p className="fr-card-sub">Founders reply to concrete projects and clear value propositions.</p>
            </div>
            <button
              type="button"
              className="fr-btn fr-btn-sm"
              onClick={() => setProjects([...projects, { title: "", summary: "", url: "" }])}
            >
              + Add Project
            </button>
          </div>

          <div className="fr-grid-3">
            <label className="fr-field">
              <span className="fr-label">GitHub URL</span>
              <input className="fr-input" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." />
            </label>
            <label className="fr-field">
              <span className="fr-label">LinkedIn URL</span>
              <input className="fr-input" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/..." />
            </label>
            <label className="fr-field">
              <span className="fr-label">Portfolio / Live Demo URL</span>
              <input className="fr-input" value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://..." />
            </label>
          </div>

          <div className="fr-grid-2" style={{ marginTop: 14 }}>
            <label className="fr-field">
              <span className="fr-label">Availability</span>
              <input className="fr-input" value={availability} onChange={(e) => setAvailability(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Outreach Writing Tone</span>
              <select className="fr-select" value={tone} onChange={(e) => setTone(e.target.value)}>
                {["Concise & Technical", "Professional", "Friendly", "Direct"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="fr-grid-2" style={{ marginTop: 14 }}>
            <label className="fr-field">
              <span className="fr-label">Core Offer / Value Pitch (used in local &amp; AI emails)</span>
              <textarea
                className="fr-textarea"
                value={offerPitch}
                onChange={(e) => setOfferPitch(e.target.value)}
                placeholder="e.g. shipping production FastAPI backends and TypeScript/React UIs fast with end-to-end tests"
              />
            </label>
            <label className="fr-field">
              <span className="fr-label">Email Signature</span>
              <textarea
                className="fr-textarea"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder={"Best regards,\nArjun Sharma\nB.Tech CSE '26 · NITK Surathkal"}
              />
            </label>
          </div>

          <label className="fr-field" style={{ marginTop: 14 }}>
            <span className="fr-label">Short Student Bio</span>
            <input className="fr-input" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="1-2 lines on what you enjoy building" />
          </label>

          {projects.length > 0 && (
            <div className="fr-stack" style={{ marginTop: 14 }}>
              <span className="fr-label">Proof-of-Work Projects</span>
              {projects.map((proj, idx) => (
                <div
                  key={idx}
                  className="fr-grid-3"
                  style={{ padding: 12, borderRadius: 8, border: "1px solid var(--fr-border)", background: "var(--fr-canvas)" }}
                >
                  <input
                    className="fr-input"
                    placeholder="Project title"
                    value={proj.title}
                    onChange={(e) => {
                      const next = [...projects];
                      next[idx] = { ...proj, title: e.target.value };
                      setProjects(next);
                    }}
                  />
                  <input
                    className="fr-input"
                    placeholder="Impact summary (metrics, stack)"
                    value={proj.summary}
                    onChange={(e) => {
                      const next = [...projects];
                      next[idx] = { ...proj, summary: e.target.value };
                      setProjects(next);
                    }}
                  />
                  <div className="fr-row">
                    <input
                      className="fr-input"
                      style={{ flex: 1 }}
                      placeholder="Repo or demo URL"
                      value={proj.url}
                      onChange={(e) => {
                        const next = [...projects];
                        next[idx] = { ...proj, url: e.target.value };
                        setProjects(next);
                      }}
                    />
                    <button
                      type="button"
                      className="fr-btn fr-btn-sm fr-btn-danger"
                      onClick={() => setProjects(projects.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="fr-between" style={{ marginTop: 16 }}>
            <span className="fr-card-sub">Saving updates sender settings automatically across Email Studio.</span>
            <button type="submit" className="fr-btn fr-btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Profile & Recompute Matches"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
