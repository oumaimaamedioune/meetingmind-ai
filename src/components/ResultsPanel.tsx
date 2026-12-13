'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  CircleCheck,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  SquareCheck,
  Trash2,
} from 'lucide-react';
import { saveMeeting } from '@/app/actions/meetings';
import type { AnalysisResult, SourceType } from '@/lib/types';

interface DraftDecision {
  key: string;
  texte: string;
  extrait: string;
}
interface DraftTask {
  key: string;
  description: string;
  responsable: string;
  echeance: string;
  extrait: string;
}

let counter = 0;
const nextKey = () => `k${++counter}`;

interface Props {
  analysis: AnalysisResult | null;
  loading: boolean;
  fileName: string;
  sourceType: SourceType;
  meetingDate: string;
  onReset: () => void;
}

export default function ResultsPanel({ analysis, loading, fileName, sourceType, meetingDate, onReset }: Props) {
  const [tab, setTab] = useState<'resume' | 'taches'>('resume');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const [title, setTitle] = useState(fileName.replace(/\.[^.]+$/, ''));
  const [date, setDate] = useState(meetingDate);
  const [summary, setSummary] = useState(analysis?.analyse.resume ?? '');
  const [decisions, setDecisions] = useState<DraftDecision[]>(
    () => analysis?.analyse.decisions.map((d) => ({ key: nextKey(), ...d })) ?? [],
  );
  const [tasks, setTasks] = useState<DraftTask[]>(
    () =>
      analysis?.analyse.taches.map((t) => ({
        key: nextKey(),
        description: t.description,
        responsable: t.responsable ?? '',
        echeance: t.echeance ?? '',
        extrait: t.extrait,
      })) ?? [],
  );

  async function save() {
    if (!analysis) return;
    setSaving(true);
    setError(null);
    try {
      const result = await saveMeeting({
        title,
        meeting_date: date,
        file_name: fileName,
        source_type: sourceType,
        transcript: analysis.transcription,
        summary,
        decisions: decisions.map((d) => ({ text: d.texte, quote: d.extrait })),
        tasks: tasks.map((t) => ({
          description: t.description,
          assignee_name: t.responsable,
          due_date: t.echeance,
          quote: t.extrait,
        })),
      });
      if (result.ok) setSavedId(result.id);
      else setError(result.error);
    } catch {
      setError("Impossible d'enregistrer pour le moment. Vérifiez votre connexion et réessayez.");
    } finally {
      setSaving(false);
    }
  }

  const tabs = (
    <div className="result-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'resume'}
        className={`tab ${tab === 'resume' ? 'active' : ''}`}
        onClick={() => setTab('resume')}
      >
        <FileText size={18} /> Résumé
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'taches'}
        className={`tab ${tab === 'taches' ? 'active' : ''}`}
        onClick={() => setTab('taches')}
      >
        <SquareCheck size={18} /> Tâches
      </button>
      <span className="spacer" />
      <button
        type="button"
        className="btn btn-ghost"
        disabled={!analysis || !!savedId}
        onClick={() => setEditing((v) => !v)}
        title={analysis ? undefined : "Disponible après l'analyse d'une réunion"}
      >
        <Pencil size={16} /> {editing ? 'Terminer' : 'Modifier'}
      </button>
    </div>
  );

  if (loading) {
    return (
      <section className="card">
        {tabs}
        <div className="analysing" role="status">
          <LoaderCircle className="spin" size={34} />
          <b>Analyse en cours…</b>
          <span className="hint">
            Une vidéo peut demander une à deux minutes. Ne fermez pas cette page.
          </span>
        </div>
      </section>
    );
  }

  if (!analysis) {
    return (
      <section className="card">
        {tabs}
        {tab === 'resume' ? (
          <>
            <div className="summary-box">
              <div className="icon-circle">
                <FileText size={24} />
              </div>
              <div>
                <h3>Résumé de la réunion</h3>
                <p className="hint" style={{ margin: 0 }}>
                  Le résumé généré par l'IA apparaîtra ici après l'analyse d'une réunion.
                </p>
              </div>
            </div>
            <h3 className="block-title">
              <span className="dot dot-violet">
                <CircleCheck size={16} />
              </span>
              Décisions prises
            </h3>
            <div className="placeholder-line">Aucune décision pour l'instant.</div>
          </>
        ) : (
          <>
            <h3 className="block-title" style={{ marginTop: 0 }}>
              <span className="dot dot-green">
                <CircleCheck size={16} />
              </span>
              Tâches à réaliser
            </h3>
            <div className="placeholder-line">
              Aucune tâche pour l'instant. Elles seront extraites automatiquement de vos réunions.
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              Un responsable ou une échéance non mentionnés dans la réunion resteront vides.
            </p>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="card">
      {tabs}

      {savedId && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 14 }}>
          Réunion enregistrée.{' '}
          <Link href={`/dashboard/meetings/${savedId}`}>Voir la réunion</Link> ·{' '}
          <button type="button" className="link-btn" onClick={onReset}>
            Analyser une autre réunion
          </button>
        </div>
      )}

      {!savedId && (
        <p className="hint" style={{ marginTop: 0 }}>
          Brouillon généré par l'IA : relisez-le, corrigez-le avec « Modifier », puis validez pour l'enregistrer.
        </p>
      )}

      {editing && (
        <div className="edit-meta">
          <div className="field">
            <label htmlFor="m-title">Titre de la réunion</label>
            <input id="m-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="m-date">Date</label>
            <input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
      )}

      {tab === 'resume' ? (
        <>
          <div className="summary-box">
            <div className="icon-circle">
              <FileText size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <h3>Résumé de la réunion</h3>
              {editing ? (
                <textarea
                  className="edit-area"
                  value={summary}
                  rows={6}
                  maxLength={20000}
                  onChange={(e) => setSummary(e.target.value)}
                  aria-label="Résumé"
                />
              ) : (
                <p>{summary || 'Aucun résumé.'}</p>
              )}
            </div>
          </div>

          <h3 className="block-title">
            <span className="dot dot-violet">
              <CircleCheck size={16} />
            </span>
            Décisions prises
          </h3>
          {decisions.length === 0 && <div className="placeholder-line">Aucune décision détectée dans cette réunion.</div>}
          <ul className="decision-list">
            {decisions.map((d) => (
              <li key={d.key}>
                {editing ? (
                  <div className="edit-row">
                    <input
                      value={d.texte}
                      maxLength={1000}
                      aria-label="Décision"
                      onChange={(e) =>
                        setDecisions((list) => list.map((x) => (x.key === d.key ? { ...x, texte: e.target.value } : x)))
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Supprimer la décision"
                      onClick={() => setDecisions((list) => list.filter((x) => x.key !== d.key))}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span>{d.texte}</span>
                    {d.extrait && <q className="quote">{d.extrait}</q>}
                  </>
                )}
              </li>
            ))}
          </ul>
          {editing && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setDecisions((l) => [...l, { key: nextKey(), texte: '', extrait: '' }])}
            >
              <Plus size={15} /> Ajouter une décision
            </button>
          )}
        </>
      ) : (
        <>
          <h3 className="block-title" style={{ marginTop: 0 }}>
            <span className="dot dot-green">
              <CircleCheck size={16} />
            </span>
            Tâches à réaliser
          </h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Responsable</th>
                  <th>Échéance</th>
                  <th>Extrait</th>
                  {editing && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {tasks.length === 0 && (
                  <tr>
                    <td colSpan={editing ? 5 : 4} style={{ color: 'var(--muted)', padding: '22px 10px' }}>
                      Aucune tâche détectée dans cette réunion.
                    </td>
                  </tr>
                )}
                {tasks.map((t) => {
                  const patch = (p: Partial<DraftTask>) =>
                    setTasks((list) => list.map((x) => (x.key === t.key ? { ...x, ...p } : x)));
                  return (
                    <tr key={t.key}>
                      <td>
                        {editing ? (
                          <input
                            className="cell-input"
                            value={t.description}
                            maxLength={1000}
                            aria-label="Description"
                            onChange={(e) => patch({ description: e.target.value })}
                          />
                        ) : (
                          t.description
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <input
                            className="cell-input"
                            value={t.responsable}
                            maxLength={120}
                            aria-label="Responsable"
                            onChange={(e) => patch({ responsable: e.target.value })}
                          />
                        ) : (
                          t.responsable || <span className="muted">Non précisé</span>
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <input
                            className="cell-input"
                            type="date"
                            value={t.echeance}
                            aria-label="Échéance"
                            onChange={(e) => patch({ echeance: e.target.value })}
                          />
                        ) : t.echeance ? (
                          t.echeance.split('-').reverse().join('/')
                        ) : (
                          <span className="muted">Non précisée</span>
                        )}
                      </td>
                      <td>{t.extrait ? <q className="quote">{t.extrait}</q> : <span className="muted">—</span>}</td>
                      {editing && (
                        <td>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Supprimer la tâche"
                            onClick={() => setTasks((l) => l.filter((x) => x.key !== t.key))}
                          >
                            <Trash2 size={17} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {editing && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginTop: 10 }}
              onClick={() =>
                setTasks((l) => [...l, { key: nextKey(), description: '', responsable: '', echeance: '', extrait: '' }])
              }
            >
              <Plus size={15} /> Ajouter une tâche
            </button>
          )}
          <p className="hint" style={{ marginTop: 12 }}>
            Un responsable ou une échéance non mentionnés dans la réunion restent vides.
          </p>
        </>
      )}

      {(analysis.avertissements.length > 0 || analysis.elements_rejetes > 0) && (
        <div className="alert alert-warn" style={{ marginTop: 14 }}>
          <b>Contrôle anti-invention :</b>{' '}
          {analysis.elements_rejetes > 0 &&
            `${analysis.elements_rejetes} élément(s) proposé(s) par l'IA ont été écartés faute de preuve dans la réunion. `}
          {analysis.avertissements.slice(0, 3).join(' ')}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}

      {!savedId && (
        <div className="save-bar">
          <span className="hint">
            Analyse en {(analysis.metriques.duree_totale_ms / 1000).toFixed(1)} s
          </span>
          <button type="button" className="btn" onClick={save} disabled={saving || !title.trim()}>
            {saving ? <LoaderCircle className="spin" size={18} /> : <Save size={18} />}
            Valider et enregistrer
          </button>
        </div>
      )}
    </section>
  );
}
